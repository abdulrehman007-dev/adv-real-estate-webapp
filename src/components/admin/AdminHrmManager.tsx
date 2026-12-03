import React, { useState, useEffect, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Edit,
  Trash2,
  Lock,
  FileText,
  X,
  Search,
  CheckSquare,
  Download,
  DollarSign,
  CheckCircle2,
  Sparkles,
  Users,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  MapPin
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmployeeActivityMapOverlay } from './EmployeeActivityMapOverlay.tsx';
import type {
  HrmEmployee,
  HrmLeaveRecord,
  HrmAttendanceRecord,
  HrmPerformanceReview,
  HrmPayrollSheet,
  HrmPayrollEntry,
  PayType
} from '../../types/index.ts';

interface AdminHrmManagerProps {
  employees: HrmEmployee[];
  leaveRecords: HrmLeaveRecord[];
  canSeePayroll: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const DEPARTMENTS = [
  'Executive',
  'Sales',
  'Marketing',
  'Property Management',
  'Operations',
  'Finance',
  'IT',
  'Legal'
];

export const PAY_TYPE_OPTIONS: Array<{ value: PayType; label: string }> = [
  { value: 'hourly', label: 'Hourly Base' },
  { value: 'daily', label: 'Daily Base' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Bi-Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'project', label: 'Project Base' }
];

function normalizePayTypeUi(raw?: string): PayType {
  if (!raw) return 'monthly';
  const norm = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (norm === 'annual' || norm === 'yearly') return 'yearly';
  if (norm === 'hourly' || norm === 'hourlybase') return 'hourly';
  if (norm === 'daily' || norm === 'dailybase') return 'daily';
  if (norm === 'weekly') return 'weekly';
  if (norm === 'biweekly') return 'biweekly';
  if (norm === 'quarterly') return 'quarterly';
  if (norm === 'project' || norm === 'projectbase') return 'project';
  return 'monthly';
}

function formatPayTypeLabel(raw?: string): string {
  const norm = normalizePayTypeUi(raw);
  return PAY_TYPE_OPTIONS.find(o => o.value === norm)?.label || 'Monthly';
}

interface CsvSchemaField {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

const CSV_SCHEMA_FIELDS: CsvSchemaField[] = [
  { key: 'fullName', label: 'Full Name', required: true, aliases: ['fullname', 'full_name', 'name', 'employee_name', 'staff_name'] },
  { key: 'email', label: 'Work Email', required: true, aliases: ['email', 'work_email', 'email_address', 'e_mail'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'telephone', 'phone_number', 'contact'] },
  { key: 'department', label: 'Department', aliases: ['department', 'dept', 'division', 'team'] },
  { key: 'designation', label: 'Designation / Role', aliases: ['designation', 'title', 'role', 'job_title', 'position'] },
  { key: 'employmentType', label: 'Employment Type', aliases: ['employmenttype', 'employment_type', 'type', 'work_type'] },
  { key: 'employmentStatus', label: 'Employment Status', aliases: ['employmentstatus', 'employment_status', 'status'] },
  { key: 'joinDate', label: 'Join Date', aliases: ['joindate', 'join_date', 'start_date', 'hire_date'] },
  { key: 'baseAmount', label: 'Base Pay Amount', aliases: ['baseamount', 'base_amount', 'salary', 'base_salary', 'pay', 'rate'] },
  { key: 'currency', label: 'Currency', aliases: ['currency', 'curr', 'pay_currency'] },
  { key: 'payFrequency', label: 'Pay Type / Frequency', aliases: ['payfrequency', 'pay_frequency', 'pay_type', 'paytype', 'frequency', 'pay_basis'] },
  { key: 'commissionRate', label: 'Commission %', aliases: ['commissionrate', 'commission_rate', 'commission', 'commission_pct'] },
  { key: 'notes', label: 'HR Notes', aliases: ['notes', 'note', 'remarks', 'comments'] }
];

function parseCsvText(raw: string): { headers: string[]; rows: string[][] } {
  const clean = raw.replace(/^\uFEFF/, '').trim();
  if (!clean) return { headers: [], rows: [] };

  const parsedRows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some(v => v.length > 0)) parsedRows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some(v => v.length > 0)) parsedRows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some(v => v.length > 0)) parsedRows.push(row);

  if (parsedRows.length === 0) return { headers: [], rows: [] };
  return { headers: parsedRows[0], rows: parsedRows.slice(1) };
}

function autoMapCsvHeaders(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const normalizedHeaders = headers.map(h => ({
    raw: h,
    norm: h.toLowerCase().trim().replace(/[\s-]+/g, '_')
  }));

  for (const field of CSV_SCHEMA_FIELDS) {
    const match = normalizedHeaders.find(
      h =>
        h.norm === field.key.toLowerCase() ||
        field.aliases.includes(h.norm) ||
        field.aliases.includes(h.norm.replace(/_/g, ''))
    );
    if (match) {
      mapping[field.key] = match.raw;
    }
  }
  return mapping;
}

export const AdminHrmManager: React.FC<AdminHrmManagerProps> = ({
  employees,
  leaveRecords,
  canSeePayroll,
  onRefresh,
  onNotify
}) => {
  const { hasPermission } = useAuth();
  const { settings, currencies, selectedCurrency, formatPrice, formatOriginalPrice, convertPrice } = useCompany();
  const displayCurrency = (selectedCurrency || settings?.defaultCurrency || 'USD').toUpperCase();

  const [subTab, setSubTab] = useState<'directory' | 'payroll' | 'attendance' | 'leave' | 'performance'>('directory');
  const [attendance, setAttendance] = useState<HrmAttendanceRecord[]>([]);
  const [reviews, setReviews] = useState<HrmPerformanceReview[]>([]);

  // Staff Directory Filters & Bulk Selection
  const [empSearch, setEmpSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);
  const [showBulkEditModal, setShowBulkEditModal] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deletingEmp, setDeletingEmp] = useState<HrmEmployee | null>(null);
  const [bulkForm, setBulkForm] = useState({
    department: '',
    employmentType: '',
    employmentStatus: '',
    payFrequency: '',
    currency: '',
    commissionRate: ''
  });

  // CSV Import Modal State
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRawRows, setCsvRawRows] = useState<string[][]>([]);
  const [csvFieldMap, setCsvFieldMap] = useState<Record<string, string>>({});
  const [csvDuplicateMode, setCsvDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [csvImporting, setCsvImporting] = useState(false);

  // Interactive Staff Activity Map Overlay
  const [activityMapOpen, setActivityMapOpen] = useState(false);
  const [activityMapEmployeeId, setActivityMapEmployeeId] = useState<string>('all');

  // Payroll State (Super Admin / hrm:manage only)
  const [payrollSheets, setPayrollSheets] = useState<HrmPayrollSheet[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<string>('');
  const [loadingPayroll, setLoadingPayroll] = useState(false);
  const [generatingPayroll, setGeneratingPayroll] = useState(false);
  const [confirmDeleteSheetId, setConfirmDeleteSheetId] = useState<string | null>(null);
  const [payrollGenForm, setPayrollGenForm] = useState({
    payPeriod: new Date().toISOString().slice(0, 7),
    defaultTaxRatePercent: '12',
    defaultAllowances: '0',
    includeInactive: false
  });
  const [entryEdits, setEntryEdits] = useState<Record<string, Partial<HrmPayrollEntry>>>({});

  // Employee Modal
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<HrmEmployee | null>(null);
  const [empForm, setEmpForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    department: 'Sales',
    designation: 'Senior Property Advisor',
    employmentType: 'full_time',
    employmentStatus: 'active',
    joinDate: new Date().toISOString().split('T')[0],
    baseAmount: '',
    currency: settings?.defaultCurrency || 'USD',
    payFrequency: 'monthly' as PayType,
    commissionRate: '20',
    notes: ''
  });

  // Document Modal
  const [docEmployee, setDocEmployee] = useState<HrmEmployee | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  // Attendance Modal
  const [showAttModal, setShowAttModal] = useState(false);
  const [attForm, setAttForm] = useState({
    employeeId: '',
    date: new Date().toISOString().split('T')[0],
    checkIn: '09:00',
    checkOut: '17:30',
    status: 'present',
    notes: ''
  });

  // Performance Review Modal
  const [showRevModal, setShowRevModal] = useState(false);
  const [revForm, setRevForm] = useState({
    employeeId: '',
    reviewPeriod: 'Q4 2026',
    rating: '5',
    strengths: '',
    areasForGrowth: '',
    goals: ''
  });

  const [saving, setSaving] = useState(false);

  const loadHrmExtras = async () => {
    try {
      const [attRes, revRes] = await Promise.all([
        api.getHrmAttendance(),
        api.getHrmPerformance()
      ]);
      setAttendance(attRes.attendance || []);
      setReviews(revRes.reviews || []);
    } catch {
      // non-blocking
    }
  };

  const loadPayrollSheets = async () => {
    if (!canSeePayroll) return;
    setLoadingPayroll(true);
    try {
      const res = await api.getPayrollSheets();
      const sheets = res.sheets || [];
      setPayrollSheets(sheets);
      if (sheets.length > 0 && (!activeSheetId || !sheets.some(s => s.id === activeSheetId))) {
        setActiveSheetId(sheets[0].id);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingPayroll(false);
    }
  };

  useEffect(() => {
    loadHrmExtras();
  }, []);

  useEffect(() => {
    if (canSeePayroll) {
      loadPayrollSheets();
    }
  }, [canSeePayroll]);

  // Clear stale selection if employees change
  useEffect(() => {
    const validIds = new Set(employees.map(e => e.id));
    setSelectedEmpIds(prev => prev.filter(id => validIds.has(id)));
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      if (deptFilter !== 'all' && emp.department !== deptFilter) return false;
      if (statusFilter !== 'all' && emp.employmentStatus !== statusFilter) return false;
      if (!empSearch.trim()) return true;
      const q = empSearch.toLowerCase();
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
      );
    });
  }, [employees, deptFilter, statusFilter, empSearch]);

  const allVisibleSelected =
    filteredEmployees.length > 0 && filteredEmployees.every(e => selectedEmpIds.includes(e.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredEmployees.map(e => e.id));
      setSelectedEmpIds(prev => prev.filter(id => !visibleSet.has(id)));
    } else {
      const merged = new Set([...selectedEmpIds, ...filteredEmployees.map(e => e.id)]);
      setSelectedEmpIds(Array.from(merged));
    }
  };

  const toggleSelectEmp = (id: string) => {
    setSelectedEmpIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  // CSV Helpers
  const applyCsvSource = (text: string, name = '') => {
    setCsvRawText(text);
    if (name) setCsvFileName(name);
    const { headers, rows } = parseCsvText(text);
    setCsvHeaders(headers);
    setCsvRawRows(rows);
    setCsvFieldMap(autoMapCsvHeaders(headers));
  };

  const handleCsvFileUpload = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    applyCsvSource(text, file.name);
  };

  const handleDownloadSampleCsv = () => {
    const sample = [
      'fullName,email,phone,department,designation,employmentType,employmentStatus,joinDate,baseAmount,currency,payFrequency,commissionRate,notes',
      'Zainab Tariq,zainab.tariq@example.com,+971501234567,Sales,Senior Luxury Advisor,full_time,active,2026-03-01,6500,USD,monthly,25,GCC Luxury Portfolio',
      'David Vance,david.vance@example.com,+447700900422,Operations,Field Inspector,contract,active,2026-04-15,55,GBP,hourly,0,Hourly inspection specialist',
      'Elena Costa,elena.costa@example.com,+34600112233,Marketing,Creative Director,remote,active,2026-02-10,18000,EUR,quarterly,0,Campaign retainer'
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'staff-directory-sample.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const mappedCsvPreviewRows = useMemo(() => {
    if (csvHeaders.length === 0 || csvRawRows.length === 0) return [];
    const headerIdx: Record<string, number> = {};
    csvHeaders.forEach((h, i) => {
      headerIdx[h] = i;
    });

    return csvRawRows.map((cols, idx) => {
      const record: Record<string, any> = { __rowNum: idx + 2 };
      for (const field of CSV_SCHEMA_FIELDS) {
        const mappedCol = csvFieldMap[field.key];
        if (mappedCol && headerIdx[mappedCol] !== undefined) {
          record[field.key] = cols[headerIdx[mappedCol]] ?? '';
        }
      }
      return record;
    });
  }, [csvHeaders, csvRawRows, csvFieldMap]);

  const csvValidationStats = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    for (const r of mappedCsvPreviewRows) {
      const hasName = String(r.fullName || '').trim().length >= 2;
      const email = String(r.email || '').trim();
      const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      if (hasName && hasEmail) valid++;
      else invalid++;
    }
    return { total: mappedCsvPreviewRows.length, valid, invalid };
  }, [mappedCsvPreviewRows]);

  const handleImportCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mappedCsvPreviewRows.length === 0) {
      onNotify('error', 'Upload or paste a valid CSV file with at least one data row.');
      return;
    }
    if (!csvFieldMap.fullName || !csvFieldMap.email) {
      onNotify('error', 'Both Full Name and Work Email columns must be mapped before importing.');
      return;
    }

    setCsvImporting(true);
    try {
      const payloadRows = mappedCsvPreviewRows.map(({ __rowNum, ...rest }) => rest);
      const res = await api.importHrmEmployeesCsv(payloadRows, csvDuplicateMode);
      onNotify('success', res.message || `Imported ${res.createdCount} staff member(s).`);
      if (res.errors && res.errors.length > 0) {
        onNotify('error', `${res.errors.length} row(s) skipped due to validation issues.`);
      }
      setShowCsvModal(false);
      setCsvRawText('');
      setCsvFileName('');
      setCsvHeaders([]);
      setCsvRawRows([]);
      setCsvFieldMap({});
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'CSV bulk import failed.');
    } finally {
      setCsvImporting(false);
    }
  };

  const openCreateEmployee = () => {
    setEditingEmp(null);
    setEmpForm({
      fullName: '',
      email: '',
      phone: '',
      department: 'Sales',
      designation: '',
      employmentType: 'full_time',
      employmentStatus: 'active',
      joinDate: new Date().toISOString().split('T')[0],
      baseAmount: '',
      currency: displayCurrency,
      payFrequency: 'monthly',
      commissionRate: '20',
      notes: ''
    });
    setShowEmpModal(true);
  };

  const openEditEmployee = (emp: HrmEmployee) => {
    setEditingEmp(emp);
    setEmpForm({
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone || '',
      department: emp.department,
      designation: emp.designation,
      employmentType: emp.employmentType,
      employmentStatus: emp.employmentStatus,
      joinDate: emp.joinDate,
      baseAmount: emp.salary ? String(emp.salary.baseAmount) : '',
      currency: emp.salary?.currency || settings?.defaultCurrency || 'USD',
      payFrequency: normalizePayTypeUi(emp.salary?.payFrequency),
      commissionRate: emp.salary?.commissionRate !== undefined ? String(emp.salary.commissionRate) : '20',
      notes: emp.notes || ''
    });
    setShowEmpModal(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        fullName: empForm.fullName,
        email: empForm.email,
        phone: empForm.phone,
        department: empForm.department,
        designation: empForm.designation,
        employmentType: empForm.employmentType,
        employmentStatus: empForm.employmentStatus,
        joinDate: empForm.joinDate,
        notes: empForm.notes
      };
      if (canSeePayroll && empForm.baseAmount) {
        payload.salary = {
          baseAmount: Number(empForm.baseAmount),
          currency: empForm.currency,
          payFrequency: empForm.payFrequency,
          commissionRate: Number(empForm.commissionRate) || 0
        };
      }
      if (editingEmp) {
        await api.updateHrmEmployee(editingEmp.id, payload);
        onNotify('success', 'Employee record updated.');
      } else {
        await api.createHrmEmployee(payload);
        onNotify('success', 'New staff member added to HR directory.');
      }
      setShowEmpModal(false);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to save employee');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deletingEmp) return;
    setSaving(true);
    try {
      const res = await api.deleteHrmEmployee(deletingEmp.id);
      onNotify('success', res.message || `Removed ${deletingEmp.fullName}.`);
      setDeletingEmp(null);
      setSelectedEmpIds(prev => prev.filter(id => id !== deletingEmp.id));
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to remove employee');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedEmpIds.length === 0) return;
    const updates: any = {};
    if (bulkForm.department) updates.department = bulkForm.department;
    if (bulkForm.employmentType) updates.employmentType = bulkForm.employmentType;
    if (bulkForm.employmentStatus) updates.employmentStatus = bulkForm.employmentStatus;
    if (canSeePayroll) {
      if (bulkForm.payFrequency) updates.payFrequency = bulkForm.payFrequency;
      if (bulkForm.currency) updates.currency = bulkForm.currency;
      if (bulkForm.commissionRate !== '') updates.commissionRate = Number(bulkForm.commissionRate);
    }
    if (Object.keys(updates).length === 0) {
      onNotify('error', 'Choose at least one field to update across selected employees.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.bulkUpdateHrmEmployees(selectedEmpIds, updates);
      onNotify('success', res.message || `Updated ${res.updatedCount} employee(s).`);
      setShowBulkEditModal(false);
      setBulkForm({
        department: '',
        employmentType: '',
        employmentStatus: '',
        payFrequency: '',
        currency: '',
        commissionRate: ''
      });
      setSelectedEmpIds([]);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Bulk edit failed');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedEmpIds.length === 0) return;
    setSaving(true);
    try {
      const res = await api.bulkDeleteHrmEmployees(selectedEmpIds);
      onNotify('success', res.message || `Removed ${res.deletedCount} employee(s).`);
      setConfirmBulkDelete(false);
      setSelectedEmpIds([]);
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Bulk remove failed');
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingPayroll(true);
    try {
      const res = await api.generatePayrollSheet({
        payPeriod: payrollGenForm.payPeriod,
        defaultTaxRatePercent: Number(payrollGenForm.defaultTaxRatePercent) || 0,
        defaultAllowances: Number(payrollGenForm.defaultAllowances) || 0,
        includeInactive: payrollGenForm.includeInactive
      });
      setPayrollSheets(prev => [res.sheet, ...prev]);
      setActiveSheetId(res.sheet.id);
      setEntryEdits({});
      onNotify('success', res.message || 'Payroll sheet auto-generated.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to generate payroll sheet');
    } finally {
      setGeneratingPayroll(false);
    }
  };

  const activeSheet = useMemo(
    () => payrollSheets.find(s => s.id === activeSheetId) || payrollSheets[0] || null,
    [payrollSheets, activeSheetId]
  );

  const handleUpdatePayrollEntry = async (entryId: string, patch: Partial<HrmPayrollEntry>) => {
    if (!activeSheet) return;
    try {
      const res = await api.updatePayrollEntry(activeSheet.id, entryId, patch);
      setPayrollSheets(prev => prev.map(s => (s.id === activeSheet.id ? res.sheet : s)));
      setEntryEdits(prev => {
        const next = { ...prev };
        delete next[entryId];
        return next;
      });
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update payroll line');
    }
  };

  const handleSheetStatus = async (status: 'draft' | 'approved' | 'paid') => {
    if (!activeSheet) return;
    setSaving(true);
    try {
      const res = await api.updatePayrollSheetStatus(activeSheet.id, status);
      setPayrollSheets(prev => prev.map(s => (s.id === activeSheet.id ? res.sheet : s)));
      onNotify('success', `Payroll sheet marked as ${status}.`);
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update sheet status');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSheet = async () => {
    if (!confirmDeleteSheetId) return;
    setSaving(true);
    try {
      await api.deletePayrollSheet(confirmDeleteSheetId);
      const remaining = payrollSheets.filter(s => s.id !== confirmDeleteSheetId);
      setPayrollSheets(remaining);
      setActiveSheetId(remaining[0]?.id || '');
      setConfirmDeleteSheetId(null);
      onNotify('success', 'Payroll sheet deleted.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to delete sheet');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPayrollCsv = () => {
    if (!activeSheet) return;
    const headers = [
      'Employee',
      'Department',
      'Designation',
      'Currency',
      'Pay Type',
      'Base Salary',
      'Allowances',
      'Bonus',
      'Commission',
      'Gross Pay',
      'Tax %',
      'Tax Deduction',
      'Other Deductions',
      'Net Pay',
      'Status'
    ];
    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = activeSheet.entries.map(en =>
      [
        en.employeeName,
        en.department,
        en.designation,
        en.currency,
        formatPayTypeLabel(en.payFrequency),
        en.baseSalary,
        en.allowances,
        en.bonus,
        en.commissionEarnings,
        en.grossPay,
        en.taxRatePercent,
        en.taxDeduction,
        en.otherDeductions,
        en.netPay,
        en.status
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-${activeSheet.payPeriod}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('success', `Exported payroll-${activeSheet.payPeriod}.csv.`);
  };

  const handleDownloadPayrollPdf = () => {
    if (!activeSheet) return;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(18, 18, 18);
    doc.rect(0, 0, pageW, 24, 'F');
    doc.setTextColor(245, 158, 11);
    doc.setFontSize(14);
    doc.text(settings?.companyName || 'Global Real Estate Advisory', 14, 11);
    doc.setTextColor(225, 225, 225);
    doc.setFontSize(9.5);
    doc.text(
      `CONFIDENTIAL PAYROLL SHEET — ${activeSheet.periodLabel} (${activeSheet.payPeriod})  |  Status: ${activeSheet.status.toUpperCase()}`,
      14,
      18
    );

    let y = 33;
    const cols = [
      { label: 'Employee', x: 14 },
      { label: 'Department', x: 60 },
      { label: 'Cur / Type', x: 96 },
      { label: 'Base', x: 122 },
      { label: 'Allow/Bonus', x: 148 },
      { label: 'Comm.', x: 176 },
      { label: 'Gross', x: 202 },
      { label: 'Tax + Ded.', x: 228 },
      { label: 'Net Pay', x: 256 },
      { label: 'Status', x: 280 }
    ];

    doc.setFillColor(244, 244, 245);
    doc.rect(12, y - 5, pageW - 24, 7.5, 'F');
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(8);
    cols.forEach(c => doc.text(c.label, c.x, y));
    y += 7;

    activeSheet.entries.forEach((entry, idx) => {
      if (y > 185) {
        doc.addPage();
        y = 20;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 249);
        doc.rect(12, y - 4.5, pageW - 24, 6.5, 'F');
      }
      doc.setTextColor(20, 20, 20);
      doc.text(entry.employeeName.slice(0, 22), 14, y);
      doc.text(entry.department.slice(0, 16), 60, y);
      doc.text(`${entry.currency}/${formatPayTypeLabel(entry.payFrequency).slice(0, 7)}`, 96, y);
      doc.text(entry.baseSalary.toLocaleString(), 122, y);
      doc.text((entry.allowances + entry.bonus).toLocaleString(), 148, y);
      doc.text(entry.commissionEarnings.toLocaleString(), 176, y);
      doc.text(entry.grossPay.toLocaleString(), 202, y);
      doc.text((entry.taxDeduction + entry.otherDeductions).toLocaleString(), 228, y);
      doc.setTextColor(5, 120, 80);
      doc.text(entry.netPay.toLocaleString(), 256, y);
      doc.setTextColor(60, 60, 60);
      doc.text(entry.status.toUpperCase(), 280, y);
      y += 6.5;
    });

    y += 5;
    if (y > 182) {
      doc.addPage();
      y = 20;
    }
    doc.setDrawColor(200, 180, 140);
    doc.line(14, y, pageW - 14, y);
    y += 7;
    doc.setFontSize(9);
    doc.setTextColor(20, 20, 20);
    doc.text('Disbursement Totals by Currency:', 14, y);
    y += 6;
    doc.setFontSize(8.5);
    Object.entries(activeSheet.totalsByCurrency || {}).forEach(([cur, t]) => {
      doc.text(
        `${cur} (${t.count} staff): Gross ${formatOriginalPrice(t.gross, cur)}  |  Tax ${formatOriginalPrice(t.tax, cur)}  |  Net Payable ${formatOriginalPrice(t.net, cur)}`,
        14,
        y
      );
      y += 5.5;
    });
    const pdfCons = Object.entries(activeSheet.totalsByCurrency || {}).reduce(
      (acc, [cur, t]) => ({
        gross: acc.gross + convertPrice(t.gross, cur, displayCurrency),
        tax: acc.tax + convertPrice(t.tax, cur, displayCurrency),
        net: acc.net + convertPrice(t.net, cur, displayCurrency)
      }),
      { gross: 0, tax: 0, net: 0 }
    );
    doc.setFontSize(9);
    doc.text(
      `Consolidated Total (${displayCurrency}): Gross ${formatOriginalPrice(Math.round(pdfCons.gross), displayCurrency)}  |  Tax ${formatOriginalPrice(Math.round(pdfCons.tax), displayCurrency)}  |  Net Payable ${formatOriginalPrice(Math.round(pdfCons.net), displayCurrency)}`,
      14,
      y + 1.5
    );

    doc.save(`payroll-sheet-${activeSheet.payPeriod}.pdf`);
    onNotify('success', `Downloaded payroll-sheet-${activeSheet.payPeriod}.pdf.`);
  };

  const handleAttachDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docEmployee || !docFile || !docTitle.trim()) return;
    setSaving(true);
    try {
      const uploaded = await api.uploadPrivateDocument(docFile);
      await api.attachHrmDocument(docEmployee.id, {
        title: docTitle.trim(),
        fileUrl: uploaded.file.secureUrl,
        isConfidential: true
      });
      setDocEmployee(null);
      setDocTitle('');
      setDocFile(null);
      onNotify('success', 'Confidential HR document attached securely.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Document upload failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.recordHrmAttendance(attForm);
      setShowAttModal(false);
      onNotify('success', 'Attendance record saved.');
      await loadHrmExtras();
    } catch (err: any) {
      onNotify('error', err.message || 'Attendance failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.recordHrmPerformance(revForm);
      setShowRevModal(false);
      onNotify('success', 'Performance evaluation saved.');
      await loadHrmExtras();
    } catch (err: any) {
      onNotify('error', err.message || 'Review failed');
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: 'directory' | 'payroll' | 'attendance' | 'leave' | 'performance'; label: string }> = [
    { id: 'directory', label: `Staff Directory (${employees.length})` },
    ...(canSeePayroll ? [{ id: 'payroll' as const, label: `Payroll Sheets (${payrollSheets.length})` }] : []),
    { id: 'attendance', label: `Attendance Log (${attendance.length})` },
    { id: 'leave', label: `Leave Requests (${leaveRecords.length})` },
    { id: 'performance', label: `Performance Reviews (${reviews.length})` }
  ];

  const surfaceCls = 'bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800';
  const inputCls =
    'bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500';
  const tableHeadCls =
    'bg-stone-100 dark:bg-stone-900 text-stone-600 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800';
  const divideCls = 'divide-y divide-stone-200 dark:divide-stone-800';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
            Human Resources & Automated Payroll
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Manage staff profiles, bulk CSV imports, all pay bases (hourly to project), automated payroll sheets, attendance, and reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActivityMapEmployeeId('all');
              setActivityMapOpen(true);
            }}
            className="inline-flex items-center gap-1.5 bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-amber-300 border border-stone-700 font-semibold px-3.5 py-2 rounded-lg text-xs cursor-pointer shadow-sm"
          >
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span>Activity Map Overlay</span>
          </button>

          {!canSeePayroll && (
            <div className={`inline-flex items-center gap-1.5 ${surfaceCls} text-stone-600 dark:text-stone-400 px-3 py-1.5 rounded-lg text-xs`}>
              <Lock className="w-3.5 h-3.5 text-amber-500" />
              <span>Payroll restricted to Super Admin</span>
            </div>
          )}
          {hasPermission('hrm', 'create') && (
            <>
              <button
                type="button"
                onClick={() => setShowCsvModal(true)}
                className="inline-flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 border border-stone-300 dark:border-stone-700 font-semibold px-3.5 py-2 rounded-lg text-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={openCreateEmployee}
                className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Employee</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className={`flex flex-wrap gap-1.5 ${surfaceCls} p-2 rounded-xl text-xs`}>
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
              subTab === t.id
                ? 'bg-amber-600 text-stone-950'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Staff Directory */}
      {subTab === 'directory' && (
        <div className="space-y-3">
          {/* Directory Filter & Search Toolbar */}
          <div className={`${surfaceCls} p-3.5 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs`}>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className={`${inputCls} px-3 py-1.5 cursor-pointer`}
              >
                <option value="all">All Departments</option>
                {DEPARTMENTS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={`${inputCls} px-3 py-1.5 cursor-pointer`}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="probation">Probation</option>
                <option value="on_leave">On Leave</option>
                <option value="terminated">Terminated</option>
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search name, email, role..."
                className={`w-full sm:w-64 pl-8 pr-3 py-1.5 ${inputCls}`}
              />
            </div>
          </div>

          {/* Bulk Selection Toolbar */}
          {selectedEmpIds.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-600/50 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold">
                <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>{selectedEmpIds.length} employee(s) selected</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hasPermission('hrm', 'update') && (
                  <button
                    type="button"
                    onClick={() => setShowBulkEditModal(true)}
                    className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Bulk Edit</span>
                  </button>
                )}
                {hasPermission('hrm', 'delete') && (
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(true)}
                    className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white font-bold px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Bulk Remove</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEmpIds([])}
                  className="px-3 py-1.5 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white rounded-lg cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className={`${surfaceCls} rounded-2xl overflow-x-auto text-xs`}>
            <table className="w-full text-left border-collapse min-w-[840px]">
              <thead className={tableHeadCls}>
                <tr>
                  <th className="p-3.5 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all visible employees"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="accent-amber-500 cursor-pointer"
                    />
                  </th>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Department & Role</th>
                  <th className="p-3.5">Leave Balance</th>
                  <th className="p-3.5">Documents</th>
                  {canSeePayroll && <th className="p-3.5">Compensation (Confidential)</th>}
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className={divideCls}>
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={canSeePayroll ? 8 : 7} className="p-8 text-center text-stone-500">
                      No staff members match the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map(emp => {
                    const isSelected = selectedEmpIds.includes(emp.id);
                    return (
                      <tr key={emp.id} className={`hover:bg-stone-50 dark:hover:bg-stone-900/60 ${isSelected ? 'bg-amber-50/70 dark:bg-amber-950/20' : ''}`}>
                        <td className="p-3.5">
                          <input
                            type="checkbox"
                            aria-label={`Select ${emp.fullName}`}
                            checked={isSelected}
                            onChange={() => toggleSelectEmp(emp.id)}
                            className="accent-amber-500 cursor-pointer"
                          />
                        </td>
                        <td className="p-3.5">
                          <span className="font-bold text-stone-900 dark:text-white block">{emp.fullName}</span>
                          <span className="text-[10px] text-stone-500 dark:text-stone-400">{emp.email} • {emp.phone || 'N/A'}</span>
                        </td>
                        <td className="p-3.5">
                          <span className="text-stone-800 dark:text-stone-200 block font-medium">{emp.designation}</span>
                          <span className="text-[10px] text-stone-500 dark:text-stone-400">{emp.department} • {emp.employmentType.replace('_', ' ')}</span>
                        </td>
                        <td className="p-3.5 text-stone-700 dark:text-stone-300 tabular-nums">
                          {(emp.leaveBalance?.annualTotal || 20) - (emp.leaveBalance?.annualUsed || 0)}d annual left
                        </td>
                        <td className="p-3.5 text-stone-600 dark:text-stone-400">
                          {(emp.documents || []).length} file(s)
                        </td>
                        {canSeePayroll && (
                          <td className="p-3.5 font-mono text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                            {emp.salary ? (
                              <>
                                <span>
                                  {formatPrice(emp.salary.baseAmount, undefined, emp.salary.currency)} / {formatPayTypeLabel(emp.salary.payFrequency)}
                                </span>
                                {emp.salary.currency?.toUpperCase() !== displayCurrency && (
                                  <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-normal">
                                    Contract: {formatOriginalPrice(emp.salary.baseAmount, emp.salary.currency)} ({emp.salary.currency})
                                  </span>
                                )}
                              </>
                            ) : (
                              'Not Set'
                            )}
                            {emp.salary?.commissionRate ? (
                              <span className="block text-[10px] text-stone-500 dark:text-stone-400 font-sans font-normal">
                                Commission Split: {emp.salary.commissionRate}%
                              </span>
                            ) : null}
                          </td>
                        )}
                        <td className="p-3.5">
                          <span className={`text-[10px] font-bold uppercase ${
                            emp.employmentStatus === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : emp.employmentStatus === 'terminated'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}>
                            {emp.employmentStatus.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActivityMapEmployeeId(emp.id);
                                setActivityMapOpen(true);
                              }}
                              className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-sky-600 dark:text-sky-400 cursor-pointer"
                              title="View Activity Cluster on Map"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                            </button>
                            {hasPermission('hrm', 'update') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDocEmployee(emp);
                                    setDocTitle('');
                                    setDocFile(null);
                                  }}
                                  className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-amber-600 dark:text-amber-400 cursor-pointer"
                                  title="Attach Confidential Document"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditEmployee(emp)}
                                  className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white cursor-pointer"
                                  title="Edit Employee"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {hasPermission('hrm', 'delete') && (
                              <button
                                type="button"
                                onClick={() => setDeletingEmp(emp)}
                                className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950 rounded text-red-600 dark:text-red-400 cursor-pointer"
                                title="Remove Employee"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Automated Payroll Sheets (Super Admin / hrm:manage) */}
      {subTab === 'payroll' && canSeePayroll && (
        <div className="space-y-5 text-xs">
          {/* Generator Card */}
          <form onSubmit={handleGeneratePayroll} className={`${surfaceCls} p-5 rounded-2xl space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <Sparkles className="w-4 h-4" />
                  <span>Auto-Generate Monthly Payroll Sheet</span>
                </h3>
                <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                  Automatically normalizes hourly, daily, weekly, bi-weekly, monthly, quarterly, yearly, and project-based pay rates, pulls completed commissions, and calculates tax & net pay.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Pay Period (Month) *</label>
                <input
                  type="month"
                  required
                  value={payrollGenForm.payPeriod}
                  onChange={(e) => setPayrollGenForm(prev => ({ ...prev, payPeriod: e.target.value }))}
                  className={`w-full ${inputCls} p-2`}
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Default Tax Withholding (%)</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  step="0.5"
                  value={payrollGenForm.defaultTaxRatePercent}
                  onChange={(e) => setPayrollGenForm(prev => ({ ...prev, defaultTaxRatePercent: e.target.value }))}
                  className={`w-full ${inputCls} p-2 font-mono`}
                />
              </div>
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Default Monthly Allowance</label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={payrollGenForm.defaultAllowances}
                  onChange={(e) => setPayrollGenForm(prev => ({ ...prev, defaultAllowances: e.target.value }))}
                  className={`w-full ${inputCls} p-2 font-mono`}
                />
              </div>
              <label className="flex items-center gap-2 p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 cursor-pointer text-stone-700 dark:text-stone-300">
                <input
                  type="checkbox"
                  checked={payrollGenForm.includeInactive}
                  onChange={(e) => setPayrollGenForm(prev => ({ ...prev, includeInactive: e.target.checked }))}
                  className="accent-amber-500"
                />
                <span>Include inactive/probation</span>
              </label>
              <button
                type="submit"
                disabled={generatingPayroll}
                className="inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2.5 rounded-lg uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>{generatingPayroll ? 'Generating...' : 'Generate Payroll Sheet'}</span>
              </button>
            </div>
          </form>

          {/* Saved Payroll Sheets Selector */}
          {loadingPayroll ? (
            <div className={`${surfaceCls} p-8 rounded-2xl text-center text-stone-500 dark:text-stone-400`}>
              Loading payroll ledger...
            </div>
          ) : payrollSheets.length === 0 ? (
            <div className={`${surfaceCls} p-10 rounded-2xl text-center space-y-2`}>
              <Users className="w-8 h-8 text-stone-400 dark:text-stone-600 mx-auto" />
              <h4 className="font-serif text-base font-bold text-stone-900 dark:text-white">No Payroll Sheets Generated Yet</h4>
              <p className="text-stone-600 dark:text-stone-400 max-w-md mx-auto">
                Select a month above and click &ldquo;Generate Payroll Sheet&rdquo; to compute salaries, commissions, and net payouts automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Sheet Tabs */}
              <div className="flex flex-wrap gap-2">
                {payrollSheets.map(sh => {
                  const isCurrent = activeSheet?.id === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setActiveSheetId(sh.id)}
                      className={`px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-white dark:bg-stone-950 border-amber-500 text-stone-900 dark:text-white shadow-lg'
                          : 'bg-stone-50 dark:bg-stone-950/60 border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold">{sh.periodLabel}</span>
                        <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          sh.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
                            : sh.status === 'approved'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        }`}>
                          {sh.status}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-500 block mt-0.5">
                        {sh.entries.length} staff · {new Date(sh.generatedAt).toLocaleDateString()}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeSheet && (
                <div className={`${surfaceCls} rounded-2xl overflow-hidden`}>
                  {/* Sheet Control Header */}
                  <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-serif text-lg font-bold text-stone-900 dark:text-white">{activeSheet.periodLabel} Payroll Sheet</h4>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                          activeSheet.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-400 dark:border-emerald-800'
                            : activeSheet.status === 'approved'
                              ? 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800'
                              : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                        }`}>
                          {activeSheet.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">
                        Generated {new Date(activeSheet.generatedAt).toLocaleString()} by {activeSheet.generatedBy}. Edit pay basis, base, allowances, bonuses, commissions, or tax % inline — every modification is recorded in the Payroll Audit Log.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeSheet.status === 'draft' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSheetStatus('approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Sheet</span>
                        </button>
                      )}
                      {activeSheet.status !== 'paid' && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSheetStatus('paid')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer"
                        >
                          <DollarSign className="w-3.5 h-3.5" />
                          <span>Mark All Paid</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDownloadPayrollPdf}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 border border-amber-500/40 text-amber-800 dark:text-amber-300 font-semibold rounded-lg cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Payroll PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportPayrollCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-900 dark:hover:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-semibold rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSheetId(activeSheet.id)}
                        className="p-1.5 bg-stone-100 dark:bg-stone-900 hover:bg-red-50 dark:hover:bg-red-950 border border-stone-200 dark:border-stone-800 text-red-600 dark:text-red-400 rounded-lg cursor-pointer"
                        title="Delete Payroll Sheet"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Interactive Payroll Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1100px] tabular-nums">
                      <thead className={tableHeadCls}>
                        <tr>
                          <th className="p-3">Employee</th>
                          <th className="p-3">Cur / Pay Type</th>
                          <th className="p-3">Monthly Base</th>
                          <th className="p-3">Allowances</th>
                          <th className="p-3">Bonus</th>
                          <th className="p-3">Commissions</th>
                          <th className="p-3">Gross Pay</th>
                          <th className="p-3">Tax % (Amt)</th>
                          <th className="p-3">Other Ded.</th>
                          <th className="p-3">Net Pay</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className={divideCls}>
                        {activeSheet.entries.map(entry => {
                          const draft = entryEdits[entry.id] || {};
                          const curBase = draft.baseSalary ?? entry.baseSalary;
                          const curAllow = draft.allowances ?? entry.allowances;
                          const curBonus = draft.bonus ?? entry.bonus;
                          const curComm = draft.commissionEarnings ?? entry.commissionEarnings;
                          const curTaxPct = draft.taxRatePercent ?? entry.taxRatePercent;
                          const curOther = draft.otherDeductions ?? entry.otherDeductions;

                          return (
                            <tr key={entry.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/50">
                              <td className="p-3">
                                <span className="font-bold text-stone-900 dark:text-white block">{entry.employeeName}</span>
                                <span className="text-[10px] text-stone-500 dark:text-stone-400">{entry.designation} · {entry.department}</span>
                              </td>
                              <td className="p-3 font-mono text-stone-700 dark:text-stone-300 space-y-1">
                                <span className="text-amber-700 dark:text-amber-400 font-bold block">{entry.currency}</span>
                                <select
                                  value={normalizePayTypeUi(entry.payFrequency)}
                                  onChange={(e) =>
                                    handleUpdatePayrollEntry(entry.id, { payFrequency: e.target.value as PayType })
                                  }
                                  className={`${inputCls} px-1.5 py-0.5 text-[10px] font-sans cursor-pointer`}
                                >
                                  {PAY_TYPE_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                  ))}
                                </select>
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="10"
                                  value={curBase}
                                  onChange={(e) => setEntryEdits(prev => ({ ...prev, [entry.id]: { ...prev[entry.id], baseSalary: Number(e.target.value) } }))}
                                  onBlur={() => {
                                    if (draft.baseSalary !== undefined && draft.baseSalary !== entry.baseSalary) {
                                      handleUpdatePayrollEntry(entry.id, { baseSalary: draft.baseSalary });
                                    }
                                  }}
                                  className={`w-24 ${inputCls} px-2 py-1 font-mono`}
                                />
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="10"
                                  value={curAllow}
                                  onChange={(e) => setEntryEdits(prev => ({ ...prev, [entry.id]: { ...prev[entry.id], allowances: Number(e.target.value) } }))}
                                  onBlur={() => {
                                    if (draft.allowances !== undefined && draft.allowances !== entry.allowances) {
                                      handleUpdatePayrollEntry(entry.id, { allowances: draft.allowances });
                                    }
                                  }}
                                  className={`w-20 ${inputCls} px-2 py-1 font-mono`}
                                />
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="10"
                                  value={curBonus}
                                  onChange={(e) => setEntryEdits(prev => ({ ...prev, [entry.id]: { ...prev[entry.id], bonus: Number(e.target.value) } }))}
                                  onBlur={() => {
                                    if (draft.bonus !== undefined && draft.bonus !== entry.bonus) {
                                      handleUpdatePayrollEntry(entry.id, { bonus: draft.bonus });
                                    }
                                  }}
                                  className={`w-20 ${inputCls} px-2 py-1 font-mono`}
                                />
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="10"
                                  value={curComm}
                                  onChange={(e) => setEntryEdits(prev => ({ ...prev, [entry.id]: { ...prev[entry.id], commissionEarnings: Number(e.target.value) } }))}
                                  onBlur={() => {
                                    if (draft.commissionEarnings !== undefined && draft.commissionEarnings !== entry.commissionEarnings) {
                                      handleUpdatePayrollEntry(entry.id, { commissionEarnings: draft.commissionEarnings });
                                    }
                                  }}
                                  className={`w-24 ${inputCls} px-2 py-1 text-sky-700 dark:text-sky-300 font-mono`}
                                />
                              </td>
                              <td className="p-3 font-mono font-semibold text-stone-900 dark:text-white">
                                {formatPrice(entry.grossPay, undefined, entry.currency)}
                                {entry.currency.toUpperCase() !== displayCurrency && (
                                  <span className="block text-[10px] font-normal text-stone-500 dark:text-stone-400">
                                    {formatOriginalPrice(entry.grossPay, entry.currency)}
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    max="65"
                                    step="0.5"
                                    value={curTaxPct}
                                    onChange={(e) => setEntryEdits(prev => ({ ...prev, [entry.id]: { ...prev[entry.id], taxRatePercent: Number(e.target.value) } }))}
                                    onBlur={() => {
                                      if (draft.taxRatePercent !== undefined && draft.taxRatePercent !== entry.taxRatePercent) {
                                        handleUpdatePayrollEntry(entry.id, { taxRatePercent: draft.taxRatePercent });
                                      }
                                    }}
                                    className={`w-14 ${inputCls} px-1.5 py-1 font-mono`}
                                  />
                                  <span className="text-[10px] text-red-600 dark:text-red-400 font-mono">
                                    (-{entry.taxDeduction.toLocaleString()})
                                  </span>
                                </div>
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="10"
                                  value={curOther}
                                  onChange={(e) => setEntryEdits(prev => ({ ...prev, [entry.id]: { ...prev[entry.id], otherDeductions: Number(e.target.value) } }))}
                                  onBlur={() => {
                                    if (draft.otherDeductions !== undefined && draft.otherDeductions !== entry.otherDeductions) {
                                      handleUpdatePayrollEntry(entry.id, { otherDeductions: draft.otherDeductions });
                                    }
                                  }}
                                  className={`w-20 ${inputCls} px-2 py-1 text-red-600 dark:text-red-300 font-mono`}
                                />
                              </td>
                              <td className="p-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                {formatPrice(entry.netPay, undefined, entry.currency)}
                                {entry.currency.toUpperCase() !== displayCurrency && (
                                  <span className="block text-[10px] font-normal text-stone-500 dark:text-stone-400">
                                    {formatOriginalPrice(entry.netPay, entry.currency)}
                                  </span>
                                )}
                              </td>
                              <td className="p-3">
                                <select
                                  value={entry.status}
                                  onChange={(e) => handleUpdatePayrollEntry(entry.id, { status: e.target.value as any })}
                                  className={`${inputCls} px-2 py-1 text-[11px] cursor-pointer`}
                                >
                                  <option value="draft">Draft</option>
                                  <option value="approved">Approved</option>
                                  <option value="paid">Paid</option>
                                </select>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Currency Summary Totals */}
                  <div className="p-4 sm:p-5 bg-stone-50 dark:bg-stone-900/50 border-t border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 tabular-nums">
                    {(() => {
                      const entries = Object.entries(activeSheet.totalsByCurrency || {});
                      const consolidated = entries.reduce(
                        (acc, [cur, tot]) => ({
                          count: acc.count + (tot.count || 0),
                          gross: acc.gross + convertPrice(tot.gross || 0, cur, displayCurrency),
                          tax: acc.tax + convertPrice(tot.tax || 0, cur, displayCurrency),
                          net: acc.net + convertPrice(tot.net || 0, cur, displayCurrency)
                        }),
                        { count: 0, gross: 0, tax: 0, net: 0 }
                      );
                      return entries.length > 0 ? (
                        <div className={`${surfaceCls} rounded-xl p-3.5 space-y-1 border-amber-500/40`}>
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                              Consolidated Total ({displayCurrency})
                            </span>
                            <span className="text-[10px] text-stone-500 dark:text-stone-400">{consolidated.count} employee(s)</span>
                          </div>
                          <div className="flex justify-between text-[11px] text-stone-600 dark:text-stone-400">
                            <span>Gross Payroll:</span>
                            <span className="font-mono text-stone-900 dark:text-white">
                              {formatOriginalPrice(Math.round(consolidated.gross), displayCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between text-[11px] text-stone-600 dark:text-stone-400">
                            <span>Tax Withheld:</span>
                            <span className="font-mono text-red-600 dark:text-red-400">
                              -{formatOriginalPrice(Math.round(consolidated.tax), displayCurrency)}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs font-bold border-t border-stone-200 dark:border-stone-800 pt-1.5 mt-1">
                            <span className="text-stone-800 dark:text-stone-200">Total Net Disbursement:</span>
                            <span className="font-mono text-emerald-700 dark:text-emerald-400">
                              {formatOriginalPrice(Math.round(consolidated.net), displayCurrency)}
                            </span>
                          </div>
                        </div>
                      ) : null;
                    })()}
                    {Object.entries(activeSheet.totalsByCurrency || {}).map(([cur, tot]) => (
                      <div key={cur} className={`${surfaceCls} rounded-xl p-3.5 space-y-1`}>
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{cur} Summary</span>
                          <span className="text-[10px] text-stone-500 dark:text-stone-400">{tot.count} employee(s)</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-stone-600 dark:text-stone-400">
                          <span>Gross Payroll:</span>
                          <span className="font-mono text-stone-900 dark:text-white">{formatOriginalPrice(tot.gross, cur)}</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-stone-600 dark:text-stone-400">
                          <span>Tax Withheld:</span>
                          <span className="font-mono text-red-600 dark:text-red-400">-{formatOriginalPrice(tot.tax, cur)}</span>
                        </div>
                        <div className="flex justify-between text-xs font-bold border-t border-stone-200 dark:border-stone-800 pt-1.5 mt-1">
                          <span className="text-stone-800 dark:text-stone-200">Total Net Disbursement:</span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-400">{formatOriginalPrice(tot.net, cur)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Attendance */}
      {subTab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setAttForm(prev => ({ ...prev, employeeId: employees[0]?.id || '' }));
                setShowAttModal(true);
              }}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs uppercase cursor-pointer"
            >
              + Log Attendance
            </button>
          </div>
          <div className={`${surfaceCls} rounded-2xl overflow-x-auto text-xs`}>
            <table className="w-full text-left border-collapse">
              <thead className={tableHeadCls}>
                <tr>
                  <th className="p-3.5">Employee</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Check In / Out</th>
                  <th className="p-3.5">Hours</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className={divideCls}>
                {attendance.map(rec => (
                  <tr key={rec.id}>
                    <td className="p-3.5 font-bold text-stone-900 dark:text-white">{rec.employeeName}</td>
                    <td className="p-3.5 font-mono text-stone-700 dark:text-stone-300">{rec.date}</td>
                    <td className="p-3.5 font-mono text-stone-500 dark:text-stone-400">{rec.checkIn || '—'} → {rec.checkOut || 'Active'}</td>
                    <td className="p-3.5 text-amber-700 dark:text-amber-300 tabular-nums">{rec.hoursWorked ? `${rec.hoursWorked}h` : '—'}</td>
                    <td className="p-3.5 uppercase text-[10px] font-bold text-emerald-700 dark:text-emerald-400">{rec.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Leave Requests */}
      {subTab === 'leave' && (
        <div className={`${surfaceCls} p-6 rounded-2xl space-y-3 text-xs`}>
          {leaveRecords.length === 0 ? (
            <p className="text-stone-500 text-center py-6">No leave requests on record.</p>
          ) : (
            leaveRecords.map(rec => (
              <div key={rec.id} className="p-3.5 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-stone-900 dark:text-white">{rec.employeeName}</span>
                  <span className="text-stone-600 dark:text-stone-400 ml-2 capitalize">
                    ({rec.leaveType} • {rec.days} days: {rec.startDate} to {rec.endDate})
                  </span>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5">{rec.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  {rec.status === 'pending' && hasPermission('hrm', 'approve') ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.reviewHrmLeave(rec.id, 'approved');
                          onNotify('success', `Approved leave for ${rec.employeeName}.`);
                          await onRefresh();
                        }}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1 rounded text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.reviewHrmLeave(rec.id, 'rejected');
                          onNotify('success', `Rejected leave for ${rec.employeeName}.`);
                          await onRefresh();
                        }}
                        className="bg-red-600 hover:bg-red-500 text-white px-3 py-1 rounded text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <span className={`text-[10px] font-bold uppercase ${rec.status === 'approved' ? 'text-emerald-700 dark:text-emerald-400' : rec.status === 'rejected' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {rec.status}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Performance Reviews */}
      {subTab === 'performance' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setRevForm(prev => ({ ...prev, employeeId: employees[0]?.id || '' }));
                setShowRevModal(true);
              }}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs uppercase cursor-pointer"
            >
              + Record Evaluation
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {reviews.map(r => (
              <div key={r.id} className={`${surfaceCls} p-5 rounded-2xl space-y-2`}>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-900 dark:text-white text-sm">{r.employeeName}</span>
                  <span className="bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800 border px-2 py-0.5 rounded font-bold">
                    {r.rating}/5 • {r.reviewPeriod}
                  </span>
                </div>
                <p className="text-stone-700 dark:text-stone-300"><strong>Strengths:</strong> {r.strengths}</p>
                <p className="text-stone-600 dark:text-stone-400"><strong>Goals:</strong> {r.goals}</p>
                <p className="text-[10px] text-stone-500">Reviewed by {r.reviewerName} on {r.reviewDate}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className={`${surfaceCls} text-stone-900 dark:text-white rounded-2xl w-full max-w-4xl my-6 overflow-hidden shadow-2xl text-xs`}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <div>
                  <h3 className="font-serif text-lg font-bold text-amber-700 dark:text-amber-400">
                    Bulk CSV Staff Directory Import
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Upload a CSV file or paste spreadsheet rows, verify automatic schema field mapping, and import up to 500 staff records.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setShowCsvModal(false)} className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportCsvSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Upload / Sample / Duplicate Handling */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <div className="md:col-span-2">
                  <label className="block text-stone-600 dark:text-stone-400 font-semibold mb-1.5">
                    Select CSV File (.csv)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-stone-100 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 hover:border-amber-500 rounded-lg cursor-pointer font-semibold">
                      <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>{csvFileName || 'Choose CSV File'}</span>
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={(e) => handleCsvFileUpload(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleDownloadSampleCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Sample CSV</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-stone-600 dark:text-stone-400 font-semibold mb-1.5">
                    Duplicate Email Policy
                  </label>
                  <select
                    value={csvDuplicateMode}
                    onChange={(e) => setCsvDuplicateMode(e.target.value as 'skip' | 'update')}
                    className={`w-full ${inputCls} p-2`}
                  >
                    <option value="skip">Skip existing emails</option>
                    <option value="update">Update existing staff by email</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-stone-600 dark:text-stone-400 font-semibold mb-1">
                  Or Paste CSV Content Directly
                </label>
                <textarea
                  rows={4}
                  value={csvRawText}
                  onChange={(e) => applyCsvSource(e.target.value)}
                  placeholder="fullName,email,phone,department,designation,employmentType,employmentStatus,joinDate,baseAmount,currency,payFrequency,commissionRate"
                  className={`w-full ${inputCls} p-2.5 font-mono text-[11px] resize-y`}
                />
              </div>

              {/* Automatic Field Mapping */}
              {csvHeaders.length > 0 && (
                <div className="space-y-3 border-t border-stone-200 dark:border-stone-800 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-white">
                      Schema Field Mapping ({csvHeaders.length} CSV columns detected)
                    </h4>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400">
                      Auto-matched by column header — adjust any mapping below.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {CSV_SCHEMA_FIELDS.filter(f =>
                      canSeePayroll ? true : !['baseAmount', 'currency', 'payFrequency', 'commissionRate'].includes(f.key)
                    ).map(field => (
                      <div
                        key={field.key}
                        className="p-2.5 bg-stone-50 dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 space-y-1"
                      >
                        <label className="block text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                          {field.label} {field.required && <span className="text-red-500">*</span>}
                        </label>
                        <select
                          value={csvFieldMap[field.key] || ''}
                          onChange={(e) =>
                            setCsvFieldMap(prev => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className={`w-full ${inputCls} px-2 py-1.5 text-[11px]`}
                        >
                          <option value="">-- Ignore / Default --</option>
                          {csvHeaders.map(h => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* Validation & Live Preview */}
                  <div className="space-y-2 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        Import Preview ({Math.min(8, mappedCsvPreviewRows.length)} of {csvValidationStats.total} rows)
                      </span>
                      <div className="flex items-center gap-3 text-[11px]">
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Valid: {csvValidationStats.valid}
                        </span>
                        {csvValidationStats.invalid > 0 && (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Missing Name/Email: {csvValidationStats.invalid}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-stone-200 dark:border-stone-800 rounded-xl">
                      <table className="w-full text-left border-collapse min-w-[680px] text-[11px]">
                        <thead className={tableHeadCls}>
                          <tr>
                            <th className="p-2.5">Row</th>
                            <th className="p-2.5">Full Name</th>
                            <th className="p-2.5">Email</th>
                            <th className="p-2.5">Department</th>
                            <th className="p-2.5">Designation</th>
                            {canSeePayroll && <th className="p-2.5">Compensation</th>}
                            <th className="p-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className={divideCls}>
                          {mappedCsvPreviewRows.slice(0, 8).map(r => {
                            const isValid =
                              String(r.fullName || '').trim().length >= 2 &&
                              /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.email || '').trim());
                            return (
                              <tr key={r.__rowNum}>
                                <td className="p-2.5 font-mono text-stone-500">#{r.__rowNum}</td>
                                <td className="p-2.5 font-semibold text-stone-900 dark:text-white">{r.fullName || '—'}</td>
                                <td className="p-2.5 font-mono text-stone-600 dark:text-stone-300">{r.email || '—'}</td>
                                <td className="p-2.5 text-stone-700 dark:text-stone-300">{r.department || 'Sales'}</td>
                                <td className="p-2.5 text-stone-700 dark:text-stone-300">{r.designation || 'Property Advisor'}</td>
                                {canSeePayroll && (
                                  <td className="p-2.5 font-mono text-emerald-700 dark:text-emerald-400">
                                    {r.baseAmount ? `${r.currency || 'USD'} ${r.baseAmount} / ${formatPayTypeLabel(r.payFrequency)}` : '—'}
                                  </td>
                                )}
                                <td className="p-2.5">
                                  <span className={`font-bold uppercase text-[10px] ${isValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                                    {isValid ? 'Ready' : 'Invalid'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setShowCsvModal(false)}
                  className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={csvImporting || csvValidationStats.valid === 0}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg uppercase cursor-pointer disabled:opacity-50"
                >
                  {csvImporting ? 'Importing...' : `Import ${csvValidationStats.valid} Valid Record(s)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Employee Remove Confirmation */}
      {deletingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} rounded-2xl w-full max-w-sm p-6 space-y-4 text-xs`}>
            <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">Remove Staff Member?</h3>
            <p className="text-stone-600 dark:text-stone-400">
              Permanently remove <strong className="text-stone-900 dark:text-white">{deletingEmp.fullName}</strong> ({deletingEmp.designation}) from the staff directory?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeletingEmp(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteEmployee}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer"
              >
                {saving ? 'Removing...' : 'Remove Employee'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Remove Confirmation */}
      {confirmBulkDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} rounded-2xl w-full max-w-sm p-6 space-y-4 text-xs`}>
            <h3 className="font-serif text-lg font-bold text-red-600 dark:text-red-400">Remove {selectedEmpIds.length} Staff Member(s)?</h3>
            <p className="text-stone-600 dark:text-stone-400">
              This removes all selected employee records from the HR staff directory. Historical payroll sheets remain preserved.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmBulkDelete(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleBulkDeleteConfirm}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer"
              >
                {saving ? 'Removing...' : `Remove ${selectedEmpIds.length} Selected`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Edit Modal */}
      {showBulkEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} text-stone-900 dark:text-white rounded-2xl w-full max-w-md p-6 space-y-4 text-xs`}>
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-700 dark:text-amber-400">
                Bulk Edit {selectedEmpIds.length} Employee(s)
              </h3>
              <button type="button" onClick={() => setShowBulkEditModal(false)} className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[11px] text-stone-600 dark:text-stone-400">
              Leave any dropdown blank to keep existing values unchanged for selected staff.
            </p>
            <form onSubmit={handleBulkEditSubmit} className="space-y-3">
              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Department</label>
                <select value={bulkForm.department} onChange={(e) => setBulkForm(prev => ({ ...prev, department: e.target.value }))} className={`w-full ${inputCls} p-2.5`}>
                  <option value="">-- No Change --</option>
                  {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Employment Type</label>
                  <select value={bulkForm.employmentType} onChange={(e) => setBulkForm(prev => ({ ...prev, employmentType: e.target.value }))} className={`w-full ${inputCls} p-2.5`}>
                    <option value="">-- No Change --</option>
                    <option value="full_time">Full Time</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="remote">Remote</option>
                  </select>
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Status</label>
                  <select value={bulkForm.employmentStatus} onChange={(e) => setBulkForm(prev => ({ ...prev, employmentStatus: e.target.value }))} className={`w-full ${inputCls} p-2.5`}>
                    <option value="">-- No Change --</option>
                    <option value="active">Active</option>
                    <option value="probation">Probation</option>
                    <option value="on_leave">On Leave</option>
                    <option value="terminated">Terminated</option>
                  </select>
                </div>
              </div>

              {canSeePayroll && (
                <div className="border-t border-stone-200 dark:border-stone-800 pt-3 grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Pay Type</label>
                    <select value={bulkForm.payFrequency} onChange={(e) => setBulkForm(prev => ({ ...prev, payFrequency: e.target.value }))} className={`w-full ${inputCls} p-2`}>
                      <option value="">No Change</option>
                      {PAY_TYPE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Currency</label>
                    <select value={bulkForm.currency} onChange={(e) => setBulkForm(prev => ({ ...prev, currency: e.target.value }))} className={`w-full ${inputCls} p-2`}>
                      <option value="">No Change</option>
                      {currencies.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Commission %</label>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="No Change"
                      value={bulkForm.commissionRate}
                      onChange={(e) => setBulkForm(prev => ({ ...prev, commissionRate: e.target.value }))}
                      className={`w-full ${inputCls} p-2`}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBulkEditModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Applying...' : 'Apply Bulk Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Payroll Sheet Confirmation */}
      {confirmDeleteSheetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} rounded-2xl w-full max-w-sm p-6 space-y-4 text-xs`}>
            <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">Delete Payroll Sheet?</h3>
            <p className="text-stone-600 dark:text-stone-400">
              This permanently removes the generated payroll sheet snapshot. You can regenerate a fresh sheet for this period at any time.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeleteSheetId(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" disabled={saving} onClick={handleDeleteSheet} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer">
                {saving ? 'Deleting...' : 'Delete Sheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Employee Modal */}
      {showEmpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className={`${surfaceCls} text-stone-900 dark:text-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8`}>
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-700 dark:text-amber-400">
                {editingEmp ? 'Edit Staff Member' : 'Add Staff Member'}
              </h3>
              <button type="button" onClick={() => setShowEmpModal(false)} className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder="Full Name *" value={empForm.fullName} onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })} className={`${inputCls} p-2.5`} />
                <input required type="email" placeholder="Work Email *" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} className={`${inputCls} p-2.5`} />
                <input placeholder="Phone" value={empForm.phone} onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })} className={`${inputCls} p-2.5`} />
                <input required placeholder="Designation *" value={empForm.designation} onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })} className={`${inputCls} p-2.5`} />
                <select value={empForm.department} onChange={(e) => setEmpForm({ ...empForm, department: e.target.value })} className={`${inputCls} p-2.5`}>
                  {DEPARTMENTS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select value={empForm.employmentType} onChange={(e) => setEmpForm({ ...empForm, employmentType: e.target.value })} className={`${inputCls} p-2.5`}>
                  <option value="full_time">Full Time</option>
                  <option value="part_time">Part Time</option>
                  <option value="contract">Contract</option>
                  <option value="remote">Remote</option>
                </select>
                <select value={empForm.employmentStatus} onChange={(e) => setEmpForm({ ...empForm, employmentStatus: e.target.value })} className={`${inputCls} p-2.5`}>
                  <option value="active">Active</option>
                  <option value="probation">Probation</option>
                  <option value="on_leave">On Leave</option>
                  <option value="terminated">Terminated</option>
                </select>
                <input type="date" value={empForm.joinDate} onChange={(e) => setEmpForm({ ...empForm, joinDate: e.target.value })} className={`${inputCls} p-2.5`} />
              </div>

              {canSeePayroll && (
                <div className="border-t border-stone-200 dark:border-stone-800 pt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Base Pay Rate</label>
                    <input type="number" value={empForm.baseAmount} onChange={(e) => setEmpForm({ ...empForm, baseAmount: e.target.value })} className={`w-full ${inputCls} p-2`} />
                  </div>
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Currency</label>
                    <input value={empForm.currency} onChange={(e) => setEmpForm({ ...empForm, currency: e.target.value.toUpperCase() })} className={`w-full ${inputCls} p-2`} />
                  </div>
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Pay Type</label>
                    <select value={empForm.payFrequency} onChange={(e) => setEmpForm({ ...empForm, payFrequency: e.target.value as PayType })} className={`w-full ${inputCls} p-2`}>
                      {PAY_TYPE_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-amber-700 dark:text-amber-400 text-[10px] mb-1">Commission %</label>
                    <input type="number" step="0.5" value={empForm.commissionRate} onChange={(e) => setEmpForm({ ...empForm, commissionRate: e.target.value })} className={`w-full ${inputCls} p-2`} />
                  </div>
                </div>
              )}

              <textarea rows={2} placeholder="HR Notes..." value={empForm.notes} onChange={(e) => setEmpForm({ ...empForm, notes: e.target.value })} className={`w-full ${inputCls} p-2.5 resize-none`} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowEmpModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Saving...' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attach Confidential Document Modal */}
      {docEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} text-stone-900 dark:text-white rounded-2xl w-full max-w-md p-6 space-y-4`}>
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-400">Attach HR Document: {docEmployee.fullName}</h3>
              <button type="button" onClick={() => setDocEmployee(null)} className="text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAttachDocument} className="space-y-3 text-xs">
              <input required placeholder="Document Title (e.g. Employment Contract 2026)" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} className={`w-full ${inputCls} p-2.5`} />
              <input type="file" required onChange={(e) => setDocFile(e.target.files?.[0] || null)} className={`w-full ${inputCls} p-2`} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDocEmployee(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Uploading...' : 'Upload & Attach'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Attendance Modal */}
      {showAttModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} text-stone-900 dark:text-white rounded-2xl w-full max-w-md p-6 space-y-4`}>
            <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-400">Log Staff Attendance</h3>
            <form onSubmit={handleRecordAttendance} className="space-y-3 text-xs">
              <select value={attForm.employeeId} onChange={(e) => setAttForm({ ...attForm, employeeId: e.target.value })} className={`w-full ${inputCls} p-2.5`}>
                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input type="date" value={attForm.date} onChange={(e) => setAttForm({ ...attForm, date: e.target.value })} className={`${inputCls} p-2`} />
                <input type="time" value={attForm.checkIn} onChange={(e) => setAttForm({ ...attForm, checkIn: e.target.value })} className={`${inputCls} p-2`} />
                <input type="time" value={attForm.checkOut} onChange={(e) => setAttForm({ ...attForm, checkOut: e.target.value })} className={`${inputCls} p-2`} />
              </div>
              <select value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value })} className={`w-full ${inputCls} p-2.5`}>
                <option value="present">Present (Office)</option>
                <option value="remote">Remote</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
              </select>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAttModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Performance Review Modal */}
      {showRevModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className={`${surfaceCls} text-stone-900 dark:text-white rounded-2xl w-full max-w-md p-6 space-y-4`}>
            <h3 className="font-serif text-base font-bold text-amber-700 dark:text-amber-400">Record Performance Review</h3>
            <form onSubmit={handleRecordReview} className="space-y-3 text-xs">
              <select value={revForm.employeeId} onChange={(e) => setRevForm({ ...revForm, employeeId: e.target.value })} className={`w-full ${inputCls} p-2.5`}>
                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Period (e.g. Q4 2026)" value={revForm.reviewPeriod} onChange={(e) => setRevForm({ ...revForm, reviewPeriod: e.target.value })} className={`${inputCls} p-2`} />
                <select value={revForm.rating} onChange={(e) => setRevForm({ ...revForm, rating: e.target.value })} className={`${inputCls} p-2`}>
                  <option value="5">5 - Exceptional</option>
                  <option value="4">4 - Exceeds Expectations</option>
                  <option value="3">3 - Meets Expectations</option>
                  <option value="2">2 - Needs Improvement</option>
                  <option value="1">1 - Unsatisfactory</option>
                </select>
              </div>
              <textarea rows={2} placeholder="Key Strengths" value={revForm.strengths} onChange={(e) => setRevForm({ ...revForm, strengths: e.target.value })} className={`w-full ${inputCls} p-2 resize-none`} />
              <textarea rows={2} placeholder="Next Quarter Goals" value={revForm.goals} onChange={(e) => setRevForm({ ...revForm, goals: e.target.value })} className={`w-full ${inputCls} p-2 resize-none`} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowRevModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">Save Review</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EmployeeActivityMapOverlay
        isOpen={activityMapOpen}
        initialEmployeeId={activityMapEmployeeId}
        onClose={() => setActivityMapOpen(false)}
      />
    </div>
  );
};
