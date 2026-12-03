import { Router, Response } from 'express';
import { db } from '../db.ts';
import { authenticateToken, requirePermission, userHasPermission, sanitizePlainText, AuthenticatedRequest } from '../auth.ts';
import type {
  HrmEmployee,
  HrmLeaveRecord,
  HrmPerformanceReview,
  HrmAttendanceRecord,
  HrmPayrollSheet,
  HrmPayrollEntry,
  PayType,
  PayrollAuditLogEntry,
  EmployeePropertyGoal,
  EmployeePropertyGoalProgress,
  StaffActivityMapEvent,
  StaffActivityMapSummary
} from '../../src/types/index.ts';

const router = Router();

const VALID_PAY_TYPES: PayType[] = [
  'hourly',
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly',
  'annual',
  'project'
];

const VALID_EMPLOYMENT_TYPES: HrmEmployee['employmentType'][] = [
  'full_time',
  'part_time',
  'contract',
  'remote'
];

const VALID_EMPLOYMENT_STATUSES: HrmEmployee['employmentStatus'][] = [
  'active',
  'probation',
  'on_leave',
  'terminated'
];

function normalizePayType(value: unknown): PayType {
  const cleaned = String(value || 'monthly')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (cleaned === 'hourly' || cleaned === 'hourly_base' || cleaned === 'per_hour' || cleaned === 'hour') return 'hourly';
  if (cleaned === 'daily' || cleaned === 'daily_base' || cleaned === 'per_day' || cleaned === 'day') return 'daily';
  if (cleaned === 'weekly' || cleaned === 'weekly_base' || cleaned === 'per_week' || cleaned === 'week') return 'weekly';
  if (cleaned === 'biweekly' || cleaned === 'bi_weekly' || cleaned === 'fortnightly') return 'biweekly';
  if (cleaned === 'quarterly' || cleaned === 'quarterly_base' || cleaned === 'quarter') return 'quarterly';
  if (cleaned === 'yearly' || cleaned === 'yearly_base' || cleaned === 'per_year' || cleaned === 'year' || cleaned === 'annual' || cleaned === 'annually') return 'yearly';
  if (cleaned === 'project' || cleaned === 'project_base' || cleaned === 'project_based' || cleaned === 'milestone') return 'project';
  return VALID_PAY_TYPES.includes(cleaned as PayType) ? (cleaned as PayType) : 'monthly';
}

function appendPayrollAuditLogs(entries: PayrollAuditLogEntry[]): void {
  db.update(d => {
    if (!Array.isArray(d.payrollAuditLogs)) d.payrollAuditLogs = [];
    for (let i = entries.length - 1; i >= 0; i--) {
      d.payrollAuditLogs.unshift(entries[i]);
    }
    if (d.payrollAuditLogs.length > 2000) {
      d.payrollAuditLogs = d.payrollAuditLogs.slice(0, 2000);
    }
  });
}

function canAccessPayroll(user: any): boolean {
  return userHasPermission(user, 'hrm', 'manage');
}

// 1. Employee Directory
router.get('/employees', authenticateToken, requirePermission('hrm', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const userCanSeePayroll = canAccessPayroll(req.user);

  const employees = data.hrmEmployees.map(emp => {
    if (!userCanSeePayroll) {
      const { salary: _, ...safeEmp } = emp;
      return safeEmp;
    }
    return emp;
  });

  res.json({
    employees,
    userCanSeePayroll
  });
});

// 2. Add Employee
router.post('/employees', authenticateToken, requirePermission('hrm', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const {
    fullName,
    email,
    phone,
    department,
    designation,
    roleName,
    employmentType,
    employmentStatus,
    joinDate,
    salary,
    onboardingTasks,
    notes
  } = req.body;

  if (!fullName || !email || !department || !designation) {
    res.status(400).json({ error: 'Full name, email, department, and designation are required.' });
    return;
  }

  const linkedUser = db.get().users.find(u => u.email.toLowerCase() === String(email).trim().toLowerCase());

  const newEmp: HrmEmployee = {
    id: `emp-${Date.now()}`,
    userId: linkedUser?.id,
    roleName: roleName || linkedUser?.role || 'Employee',
    fullName: sanitizePlainText(fullName, 120),
    email: String(email).trim().toLowerCase(),
    phone: phone ? sanitizePlainText(phone, 40) : '',
    department,
    designation: sanitizePlainText(designation, 120),
    employmentType: employmentType || 'full_time',
    employmentStatus: employmentStatus || 'active',
    joinDate: joinDate || new Date().toISOString().split('T')[0],
    salary: canAccessPayroll(user) && salary ? salary : undefined,
    onboardingTasks: Array.isArray(onboardingTasks) ? onboardingTasks : [],
    leaveBalance: {
      annualTotal: 20,
      annualUsed: 0,
      sickTotal: 10,
      sickUsed: 0
    },
    notes: notes ? sanitizePlainText(notes, 1000) : '',
    documents: []
  };

  db.update(d => {
    d.hrmEmployees.push(newEmp);
  });

  db.logAudit(user.name, 'CREATE_HRM_EMPLOYEE', 'hrm', `Created staff record for ${newEmp.fullName} (${newEmp.designation})`, user.id);

  res.status(201).json({
    success: true,
    message: 'Staff member added to HR directory.',
    employee: canAccessPayroll(user) ? newEmp : (({ salary: _, ...e }) => e)(newEmp)
  });
});

// 3a. Bulk Update Employees (must come BEFORE /employees/:id)
router.put('/employees/bulk-update', authenticateToken, requirePermission('hrm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { ids, updates } = req.body as {
    ids?: string[];
    updates?: {
      department?: string;
      employmentType?: HrmEmployee['employmentType'];
      employmentStatus?: HrmEmployee['employmentStatus'];
      payFrequency?: PayType;
      currency?: string;
      salaryCurrency?: string;
      commissionRate?: number;
    };
  };

  if (!Array.isArray(ids) || ids.length === 0 || !updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Employee ids array and updates object are required.' });
    return;
  }

  const targetIds = new Set(ids.map(String));
  let updatedCount = 0;
  const requestedCurrency = updates.salaryCurrency || updates.currency;

  db.update(d => {
    for (const emp of d.hrmEmployees) {
      if (!targetIds.has(emp.id)) continue;
      if (updates.department) emp.department = sanitizePlainText(updates.department, 80);
      if (updates.employmentType && VALID_EMPLOYMENT_TYPES.includes(updates.employmentType)) {
        emp.employmentType = updates.employmentType;
      }
      if (updates.employmentStatus && VALID_EMPLOYMENT_STATUSES.includes(updates.employmentStatus)) {
        emp.employmentStatus = updates.employmentStatus;
      }
      if (canAccessPayroll(user)) {
        if (!emp.salary && (updates.payFrequency || requestedCurrency || updates.commissionRate !== undefined)) {
          emp.salary = {
            baseAmount: 0,
            currency: d.companySettings.defaultCurrency || 'USD',
            payFrequency: 'monthly',
            commissionRate: 0
          };
        }
        if (emp.salary) {
          if (updates.payFrequency && VALID_PAY_TYPES.includes(normalizePayType(updates.payFrequency))) {
            emp.salary.payFrequency = normalizePayType(updates.payFrequency);
          }
          if (requestedCurrency) {
            emp.salary.currency = String(requestedCurrency).trim().toUpperCase().slice(0, 6);
          }
          if (updates.commissionRate !== undefined && Number.isFinite(Number(updates.commissionRate))) {
            emp.salary.commissionRate = Math.max(0, Math.min(100, Number(updates.commissionRate)));
          }
        }
      }
      updatedCount += 1;
    }
  });

  db.logAudit(user.name, 'BULK_UPDATE_HRM_EMPLOYEES', 'hrm', `Bulk updated ${updatedCount} staff directory records`, user.id);

  res.json({
    success: true,
    updatedCount,
    message: `Updated ${updatedCount} employee record(s).`
  });
});

// 3b. Bulk Delete Employees (must come BEFORE /employees/:id)
router.post('/employees/bulk-delete', authenticateToken, requirePermission('hrm', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { ids } = req.body as { ids?: string[] };

  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: 'Employee ids array is required.' });
    return;
  }

  const targetIds = new Set(ids.map(String));
  let deletedCount = 0;

  db.update(d => {
    const before = d.hrmEmployees.length;
    d.hrmEmployees = d.hrmEmployees.filter(e => !targetIds.has(e.id));
    deletedCount = before - d.hrmEmployees.length;
  });

  db.logAudit(user.name, 'BULK_DELETE_HRM_EMPLOYEES', 'hrm', `Removed ${deletedCount} employee record(s) from staff directory`, user.id);

  res.json({
    success: true,
    deletedCount,
    message: `Removed ${deletedCount} employee record(s).`
  });
});

// 3c. CSV Bulk Import Employees (must come BEFORE /employees/:id)
router.post('/employees/import-csv', authenticateToken, requirePermission('hrm', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { rows, duplicateMode = 'skip' } = req.body as {
    rows?: Array<Record<string, any>>;
    duplicateMode?: 'skip' | 'update';
  };

  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'At least one mapped employee row is required for CSV import.' });
    return;
  }
  if (rows.length > 500) {
    res.status(400).json({ error: 'Maximum 500 employee rows per CSV import batch.' });
    return;
  }

  const allowSalary = canAccessPayroll(user);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const errors: Array<{ row: number; message: string }> = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  db.update(d => {
    const defaultCur = d.companySettings.defaultCurrency || 'USD';
    rows.forEach((rawRow, idx) => {
      const rowNum = idx + 1;
      const fullName = sanitizePlainText(rawRow.fullName || '', 120);
      const email = String(rawRow.email || '').trim().toLowerCase();
      const department = sanitizePlainText(rawRow.department || 'Operations', 80) || 'Operations';
      const designation = sanitizePlainText(rawRow.designation || 'Staff Member', 120) || 'Staff Member';

      if (!fullName || !email || !emailRegex.test(email)) {
        errors.push({ row: rowNum, message: `Missing or invalid full name / email (${email || 'empty'}).` });
        skippedCount += 1;
        return;
      }

      const rawType = String(rawRow.employmentType || 'full_time').trim().toLowerCase().replace(/[\s-]+/g, '_');
      const employmentType: HrmEmployee['employmentType'] = VALID_EMPLOYMENT_TYPES.includes(rawType as HrmEmployee['employmentType'])
        ? (rawType as HrmEmployee['employmentType'])
        : rawType === 'contractor' ? 'contract' : 'full_time';

      const rawStatus = String(rawRow.employmentStatus || 'active').trim().toLowerCase().replace(/[\s-]+/g, '_');
      const employmentStatus: HrmEmployee['employmentStatus'] = VALID_EMPLOYMENT_STATUSES.includes(rawStatus as HrmEmployee['employmentStatus'])
        ? (rawStatus as HrmEmployee['employmentStatus'])
        : 'active';

      const joinDate = /^\d{4}-\d{2}-\d{2}$/.test(String(rawRow.joinDate || '').trim())
        ? String(rawRow.joinDate).trim()
        : new Date().toISOString().split('T')[0];

      const phone = rawRow.phone ? sanitizePlainText(rawRow.phone, 40) : '';
      const notes = rawRow.notes ? sanitizePlainText(rawRow.notes, 1000) : '';
      const roleName = rawRow.roleName ? sanitizePlainText(rawRow.roleName, 60) : undefined;

      const parsedSalaryAmount = Number(String(rawRow.baseAmount ?? '').replace(/[^0-9.-]/g, ''));
      const hasSalaryFields =
        allowSalary &&
        (Number.isFinite(parsedSalaryAmount) || rawRow.currency || rawRow.payFrequency || rawRow.commissionRate !== undefined);

      const salaryPayload = hasSalaryFields
        ? {
            baseAmount: Number.isFinite(parsedSalaryAmount) ? Math.max(0, parsedSalaryAmount) : 0,
            currency: String(rawRow.currency || defaultCur).trim().toUpperCase().slice(0, 6) || defaultCur,
            payFrequency: normalizePayType(rawRow.payFrequency),
            commissionRate:
              rawRow.commissionRate !== undefined && Number.isFinite(Number(rawRow.commissionRate))
                ? Math.max(0, Math.min(100, Number(rawRow.commissionRate)))
                : 0
          }
        : undefined;

      const existing = d.hrmEmployees.find(e => e.email.toLowerCase() === email);
      if (existing) {
        if (duplicateMode === 'update') {
          existing.fullName = fullName;
          if (phone) existing.phone = phone;
          existing.department = department;
          existing.designation = designation;
          existing.employmentType = employmentType;
          existing.employmentStatus = employmentStatus;
          if (joinDate) existing.joinDate = joinDate;
          if (roleName) existing.roleName = roleName;
          if (notes) existing.notes = notes;
          if (salaryPayload && allowSalary) {
            existing.salary = {
              baseAmount: Number.isFinite(parsedSalaryAmount) ? salaryPayload.baseAmount : (existing.salary?.baseAmount || 0),
              currency: rawRow.currency ? salaryPayload.currency : (existing.salary?.currency || defaultCur),
              payFrequency: rawRow.payFrequency ? salaryPayload.payFrequency : (existing.salary?.payFrequency || 'monthly'),
              commissionRate: rawRow.commissionRate !== undefined ? salaryPayload.commissionRate : (existing.salary?.commissionRate || 0)
            };
          }
          updatedCount += 1;
        } else {
          skippedCount += 1;
        }
        return;
      }

      const linkedUser = d.users.find(u => u.email.toLowerCase() === email);
      const newEmp: HrmEmployee = {
        id: `emp-${Date.now()}-${rowNum}`,
        userId: linkedUser?.id,
        roleName: roleName || linkedUser?.role || 'Employee',
        fullName,
        email,
        phone,
        department,
        designation,
        employmentType,
        employmentStatus,
        joinDate,
        salary: salaryPayload,
        onboardingTasks: [],
        leaveBalance: {
          annualTotal: 20,
          annualUsed: 0,
          sickTotal: 10,
          sickUsed: 0
        },
        notes,
        documents: []
      };
      d.hrmEmployees.push(newEmp);
      createdCount += 1;
    });
  });

  db.logAudit(
    user.name,
    'IMPORT_HRM_CSV',
    'hrm',
    `CSV import completed: ${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped`,
    user.id
  );

  res.status(createdCount > 0 ? 201 : 200).json({
    success: true,
    createdCount,
    updatedCount,
    skippedCount,
    errors,
    message: `Imported ${createdCount} new, updated ${updatedCount}, skipped ${skippedCount} employee row(s).`
  });
});

// 3. Update Employee
router.put('/employees/:id', authenticateToken, requirePermission('hrm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const updates = req.body;
  const user = req.user!;

  let updatedEmp: HrmEmployee | undefined;

  db.update(d => {
    const emp = d.hrmEmployees.find(e => e.id === id);
    if (!emp) return;

    if (updates.fullName) emp.fullName = sanitizePlainText(updates.fullName, 120);
    if (updates.email) emp.email = String(updates.email).trim().toLowerCase();
    if (updates.phone !== undefined) emp.phone = sanitizePlainText(updates.phone, 40);
    if (updates.department) emp.department = updates.department;
    if (updates.designation) emp.designation = sanitizePlainText(updates.designation, 120);
    if (updates.roleName) emp.roleName = updates.roleName;
    if (updates.employmentType) emp.employmentType = updates.employmentType;
    if (updates.employmentStatus) emp.employmentStatus = updates.employmentStatus;
    if (updates.onboardingTasks) emp.onboardingTasks = updates.onboardingTasks;
    if (updates.documents) emp.documents = updates.documents;
    if (updates.notes !== undefined) emp.notes = sanitizePlainText(updates.notes, 1000);

    if (updates.salary && canAccessPayroll(user)) {
      emp.salary = updates.salary;
    }

    updatedEmp = emp;
  });

  if (!updatedEmp) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }

  db.logAudit(user.name, 'UPDATE_HRM_EMPLOYEE', 'hrm', `Updated HR record for ${updatedEmp.fullName}`, user.id);

  res.json({
    success: true,
    message: 'Employee record updated.',
    employee: canAccessPayroll(user) ? updatedEmp : (({ salary: _, ...e }) => e)(updatedEmp)
  });
});

// 3c. Delete Single Employee
router.delete('/employees/:id', authenticateToken, requirePermission('hrm', 'delete'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const user = req.user!;
  let removedName = '';

  db.update(d => {
    const idx = d.hrmEmployees.findIndex(e => e.id === id);
    if (idx !== -1) {
      removedName = d.hrmEmployees[idx].fullName;
      d.hrmEmployees.splice(idx, 1);
    }
  });

  if (!removedName) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }

  db.logAudit(user.name, 'DELETE_HRM_EMPLOYEE', 'hrm', `Removed employee ${removedName} (${id}) from staff directory`, user.id);

  res.json({
    success: true,
    message: `Removed ${removedName} from the staff directory.`
  });
});

// 4. Attach HR Document to Employee
router.post('/employees/:id/documents', authenticateToken, requirePermission('hrm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { title, fileUrl, isConfidential } = req.body;
  if (!title || !fileUrl) {
    res.status(400).json({ error: 'Document title and fileUrl are required.' });
    return;
  }
  let updatedEmp: HrmEmployee | undefined;
  db.update(d => {
    const emp = d.hrmEmployees.find(e => e.id === req.params.id);
    if (!emp) return;
    emp.documents.push({
      id: `hrdoc-${Date.now()}`,
      title: sanitizePlainText(title, 150),
      fileUrl: String(fileUrl),
      uploadedAt: new Date().toISOString(),
      isConfidential: isConfidential !== false
    });
    updatedEmp = emp;
  });
  if (!updatedEmp) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }
  res.status(201).json({ success: true, employee: updatedEmp });
});

// 5. Attendance Logs
router.get('/attendance', authenticateToken, requirePermission('hrm', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const { date, employeeId } = req.query;
  let records = [...(db.get().hrmAttendance || [])];
  if (date) records = records.filter(r => r.date === String(date));
  if (employeeId) records = records.filter(r => r.employeeId === String(employeeId));
  res.json({ attendance: records });
});

router.post('/attendance', authenticateToken, requirePermission('hrm', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const { employeeId, date, checkIn, checkOut, status, notes } = req.body;
  const data = db.get();
  const emp = data.hrmEmployees.find(e => e.id === employeeId || e.userId === req.user!.id);

  if (!emp) {
    res.status(404).json({ error: 'Employee record not found' });
    return;
  }

  let hoursWorked: number | undefined;
  if (checkIn && checkOut) {
    const [h1, m1] = String(checkIn).split(':').map(Number);
    const [h2, m2] = String(checkOut).split(':').map(Number);
    if (!isNaN(h1) && !isNaN(h2)) {
      hoursWorked = Math.max(0, Number((((h2 * 60 + (m2 || 0)) - (h1 * 60 + (m1 || 0))) / 60).toFixed(2)));
    }
  }

  const record: HrmAttendanceRecord = {
    id: `att-${Date.now()}`,
    employeeId: emp.id,
    employeeName: emp.fullName,
    date: date || new Date().toISOString().split('T')[0],
    checkIn: checkIn || '09:00',
    checkOut: checkOut || undefined,
    status: status || 'present',
    hoursWorked,
    notes: notes ? sanitizePlainText(notes, 300) : ''
  };

  db.update(d => {
    if (!d.hrmAttendance) d.hrmAttendance = [];
    d.hrmAttendance.unshift(record);
  });

  db.logAudit(req.user!.name, 'RECORD_ATTENDANCE', 'hrm', `Recorded ${record.status} for ${emp.fullName} on ${record.date}`, req.user!.id);
  res.status(201).json({ success: true, record });
});

// 6. Leave Records & Approvals
router.get('/leave', authenticateToken, requirePermission('hrm', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json({ leaveRecords: db.get().hrmLeaveRecords });
});

router.post('/leave', authenticateToken, requirePermission('hrm', 'create'), (req: AuthenticatedRequest, res: Response): void => {
  const { employeeId, leaveType, startDate, endDate, days, reason } = req.body;
  const data = db.get();
  const emp = data.hrmEmployees.find(e => e.id === employeeId);

  if (!emp) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }

  const record: HrmLeaveRecord = {
    id: `leave-${Date.now()}`,
    employeeId,
    employeeName: emp.fullName,
    leaveType,
    startDate,
    endDate,
    days: Number(days) || 1,
    reason: reason ? sanitizePlainText(reason, 500) : '',
    status: 'pending',
    createdAt: new Date().toISOString()
  };

  db.update(d => {
    d.hrmLeaveRecords.unshift(record);
  });

  res.status(201).json({
    success: true,
    message: 'Leave application submitted.',
    leaveRecord: record
  });
});

router.patch('/leave/:id/status', authenticateToken, requirePermission('hrm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const { id } = req.params;
  const { status } = req.body;
  const user = req.user!;

  let updatedRecord: HrmLeaveRecord | undefined;

  db.update(d => {
    const l = d.hrmLeaveRecords.find(record => record.id === id);
    if (!l) return;

    l.status = status;
    l.reviewedBy = user.name;
    updatedRecord = l;

    if (status === 'approved') {
      const emp = d.hrmEmployees.find(e => e.id === l.employeeId);
      if (emp) {
        if (l.leaveType === 'annual') emp.leaveBalance.annualUsed += l.days;
        if (l.leaveType === 'sick') emp.leaveBalance.sickUsed += l.days;
      }
    }
  });

  if (!updatedRecord) {
    res.status(404).json({ error: 'Leave record not found' });
    return;
  }

  db.logAudit(user.name, 'REVIEW_LEAVE', 'hrm', `${status.toUpperCase()} leave for ${updatedRecord.employeeName}`, user.id);

  res.json({
    success: true,
    message: `Leave application ${status}.`,
    leaveRecord: updatedRecord
  });
});

// 7. Performance Reviews
router.get('/performance', authenticateToken, requirePermission('hrm', 'read'), (_req: AuthenticatedRequest, res: Response): void => {
  res.json({ reviews: db.get().hrmPerformanceReviews });
});

router.post('/performance', authenticateToken, requirePermission('hrm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const { employeeId, reviewPeriod, rating, strengths, areasForGrowth, goals } = req.body;
  const data = db.get();
  const emp = data.hrmEmployees.find(e => e.id === employeeId);

  if (!emp) {
    res.status(404).json({ error: 'Employee not found' });
    return;
  }

  const review: HrmPerformanceReview = {
    id: `rev-${Date.now()}`,
    employeeId,
    employeeName: emp.fullName,
    reviewPeriod,
    reviewerId: user.id,
    reviewerName: user.name,
    rating: Number(rating) || 5,
    strengths: strengths ? sanitizePlainText(strengths, 1000) : '',
    areasForGrowth: areasForGrowth ? sanitizePlainText(areasForGrowth, 1000) : '',
    goals: goals ? sanitizePlainText(goals, 1000) : '',
    reviewDate: new Date().toISOString().split('T')[0]
  };

  db.update(d => {
    d.hrmPerformanceReviews.unshift(review);
  });

  db.logAudit(user.name, 'RECORD_PERFORMANCE_REVIEW', 'hrm', `Performance review recorded for ${emp.fullName}`, user.id);

  res.status(201).json({
    success: true,
    message: 'Performance evaluation recorded.',
    review
  });
});

// 8. Automated Payroll Sheet Generation & Management (Strictly Super Admin / hrm:manage)
function computeSheetTotals(entries: HrmPayrollEntry[]): HrmPayrollSheet['totalsByCurrency'] {
  const totals: HrmPayrollSheet['totalsByCurrency'] = {};
  for (const entry of entries) {
    const cur = (entry.currency || 'USD').toUpperCase();
    if (!totals[cur]) {
      totals[cur] = { gross: 0, tax: 0, net: 0, count: 0 };
    }
    totals[cur].gross = Number((totals[cur].gross + entry.grossPay).toFixed(2));
    totals[cur].tax = Number((totals[cur].tax + entry.taxDeduction).toFixed(2));
    totals[cur].net = Number((totals[cur].net + entry.netPay).toFixed(2));
    totals[cur].count += 1;
  }
  return totals;
}

function normalizeMonthlyBase(emp: HrmEmployee): {
  baseMonthly: number;
  originalBaseAmount: number;
  currency: string;
  frequency: PayType;
} {
  const freq = normalizePayType(emp.salary?.payFrequency);
  const raw = Math.max(0, Number(emp.salary?.baseAmount || 0));
  const currency = (emp.salary?.currency || db.get().companySettings.defaultCurrency || 'USD').toUpperCase();

  let baseMonthly = raw;
  switch (freq) {
    case 'hourly':
      baseMonthly = raw * 160; // Standard 40h/week * 4 weeks
      break;
    case 'daily':
      baseMonthly = raw * 22; // Standard 22 working days/month
      break;
    case 'weekly':
      baseMonthly = (raw * 52) / 12;
      break;
    case 'biweekly':
      baseMonthly = (raw * 26) / 12;
      break;
    case 'quarterly':
      baseMonthly = raw / 3;
      break;
    case 'yearly':
    case 'annual':
      baseMonthly = raw / 12;
      break;
    case 'project':
    case 'monthly':
    default:
      baseMonthly = raw;
      break;
  }

  return {
    baseMonthly: Number(baseMonthly.toFixed(2)),
    originalBaseAmount: Number(raw.toFixed(2)),
    currency,
    frequency: freq
  };
}

router.get('/payroll', authenticateToken, requirePermission('hrm', 'manage'), (_req: AuthenticatedRequest, res: Response): void => {
  const sheets = [...(db.get().hrmPayrollSheets || [])].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  res.json({ sheets });
});

router.get('/payroll/audit-logs', authenticateToken, requirePermission('hrm', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const { payPeriod, employeeId, action } = req.query;
  let logs = [...(db.get().payrollAuditLogs || [])];
  if (payPeriod) {
    logs = logs.filter(l => l.payPeriod === String(payPeriod));
  }
  if (employeeId) {
    logs = logs.filter(l => l.employeeId === String(employeeId));
  }
  if (action) {
    logs = logs.filter(l => l.action === String(action));
  }
  logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  res.json({ logs });
});

router.post('/payroll/generate', authenticateToken, requirePermission('hrm', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user!;
  const rawPeriod = typeof req.body?.payPeriod === 'string' && /^\d{4}-\d{2}$/.test(req.body.payPeriod.trim())
    ? req.body.payPeriod.trim()
    : new Date().toISOString().slice(0, 7);
  const defaultTaxRate = Math.max(0, Math.min(60, Number(req.body?.defaultTaxRatePercent ?? 12) || 0));
  const defaultAllowances = Math.max(0, Number(req.body?.defaultAllowances ?? 0) || 0);
  const includeInactive = !!req.body?.includeInactive;

  const data = db.get();
  const targetEmployees = data.hrmEmployees.filter(emp => includeInactive || emp.employmentStatus === 'active');

  if (targetEmployees.length === 0) {
    res.status(400).json({ error: 'No eligible employees found to generate payroll.' });
    return;
  }

  const nowTs = Date.now();
  const entries: HrmPayrollEntry[] = targetEmployees.map((emp, idx) => {
    const { baseMonthly, originalBaseAmount, currency, frequency } = normalizeMonthlyBase(emp);
    const completedPeriodDeals = data.financeDeals.filter(
      d => d.status === 'completed' && d.month === rawPeriod && emp.userId && d.agentUserId === emp.userId
    );
    const commissionEarnings = Number(
      completedPeriodDeals
        .filter(d => (d.currency || 'USD').toUpperCase() === currency)
        .reduce((sum, d) => sum + (d.agentCommissionAmount || 0), 0)
        .toFixed(2)
    );

    const allowances = Number(defaultAllowances.toFixed(2));
    const bonus = 0;
    const grossPay = Number((baseMonthly + allowances + bonus + commissionEarnings).toFixed(2));
    const taxDeduction = Number(((grossPay * defaultTaxRate) / 100).toFixed(2));
    const otherDeductions = 0;
    const netPay = Math.max(0, Number((grossPay - taxDeduction - otherDeductions).toFixed(2)));

    return {
      id: `payrow-${emp.id}-${nowTs}-${idx}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      payPeriod: rawPeriod,
      currency,
      payFrequency: frequency,
      originalBaseAmount,
      baseSalary: baseMonthly,
      allowances,
      bonus,
      commissionEarnings,
      grossPay,
      taxRatePercent: defaultTaxRate,
      taxDeduction,
      otherDeductions,
      netPay,
      status: 'draft'
    };
  });

  const periodLabel = new Date(`${rawPeriod}-01T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });

  const nowIso = new Date().toISOString();
  const sheet: HrmPayrollSheet = {
    id: `payroll-${rawPeriod}-${nowTs}`,
    payPeriod: rawPeriod,
    periodLabel,
    generatedAt: nowIso,
    generatedBy: user.name,
    status: 'draft',
    entries,
    totalsByCurrency: computeSheetTotals(entries)
  };

  db.update(d => {
    if (!Array.isArray(d.hrmPayrollSheets)) d.hrmPayrollSheets = [];
    d.hrmPayrollSheets.unshift(sheet);
  });

  const auditItems: PayrollAuditLogEntry[] = entries.map((entry, idx) => ({
    id: `paylog-${nowTs}-${idx}`,
    sheetId: sheet.id,
    payPeriod: rawPeriod,
    periodLabel,
    employeeId: entry.employeeId,
    employeeName: entry.employeeName,
    action: 'generated',
    actorId: user.id,
    actorName: user.name,
    timestamp: nowIso,
    changes: [
      { field: 'status', before: 'none', after: 'draft' },
      { field: 'payType', before: 'none', after: entry.payFrequency },
      { field: 'netPay', before: '0', after: `${entry.currency} ${entry.netPay}` }
    ],
    notes: `Generated payroll sheet (${entry.payFrequency} pay basis)`
  }));
  appendPayrollAuditLogs(auditItems);

  db.logAudit(user.name, 'GENERATE_PAYROLL_SHEET', 'hrm', `Auto-generated payroll sheet for ${periodLabel} (${entries.length} employees)`, user.id);

  res.status(201).json({
    success: true,
    message: `Payroll sheet generated for ${periodLabel}.`,
    sheet
  });
});

router.put('/payroll/:sheetId/entries/:entryId', authenticateToken, requirePermission('hrm', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const { sheetId, entryId } = req.params;
  const body = req.body || {};
  const user = req.user!;
  let updatedSheet: HrmPayrollSheet | undefined;
  let updatedEntrySnapshot: HrmPayrollEntry | undefined;
  const diffs: Array<{ field: string; before: string; after: string }> = [];

  db.update(d => {
    const sheet = (d.hrmPayrollSheets || []).find(s => s.id === sheetId);
    if (!sheet) return;
    const entry = sheet.entries.find(e => e.id === entryId);
    if (!entry) return;

    const recordDiff = (field: string, beforeVal: any, afterVal: any) => {
      if (String(beforeVal) !== String(afterVal)) {
        diffs.push({ field, before: String(beforeVal), after: String(afterVal) });
      }
    };

    if (body.payFrequency !== undefined) {
      const nextFreq = normalizePayType(body.payFrequency);
      recordDiff('payFrequency', entry.payFrequency, nextFreq);
      entry.payFrequency = nextFreq;
    }
    if (body.baseSalary !== undefined) {
      const nextVal = Math.max(0, Number(body.baseSalary) || 0);
      recordDiff('baseSalary', entry.baseSalary, nextVal);
      entry.baseSalary = nextVal;
    }
    if (body.allowances !== undefined) {
      const nextVal = Math.max(0, Number(body.allowances) || 0);
      recordDiff('allowances', entry.allowances, nextVal);
      entry.allowances = nextVal;
    }
    if (body.bonus !== undefined) {
      const nextVal = Math.max(0, Number(body.bonus) || 0);
      recordDiff('bonus', entry.bonus, nextVal);
      entry.bonus = nextVal;
    }
    if (body.commissionEarnings !== undefined) {
      const nextVal = Math.max(0, Number(body.commissionEarnings) || 0);
      recordDiff('commissionEarnings', entry.commissionEarnings, nextVal);
      entry.commissionEarnings = nextVal;
    }
    if (body.taxRatePercent !== undefined) {
      const nextVal = Math.max(0, Math.min(65, Number(body.taxRatePercent) || 0));
      recordDiff('taxRatePercent', entry.taxRatePercent, nextVal);
      entry.taxRatePercent = nextVal;
    }
    if (body.otherDeductions !== undefined) {
      const nextVal = Math.max(0, Number(body.otherDeductions) || 0);
      recordDiff('otherDeductions', entry.otherDeductions, nextVal);
      entry.otherDeductions = nextVal;
    }
    if (body.status && ['draft', 'approved', 'paid'].includes(body.status)) {
      recordDiff('status', entry.status, body.status);
      entry.status = body.status;
      if (body.status === 'paid' && !entry.paidAt) {
        entry.paidAt = new Date().toISOString();
      }
    }
    if (body.notes !== undefined) {
      const sanitizedNotes = sanitizePlainText(body.notes, 300);
      recordDiff('notes', entry.notes || '', sanitizedNotes);
      entry.notes = sanitizedNotes;
    }

    const prevNet = entry.netPay;
    entry.grossPay = Number((entry.baseSalary + entry.allowances + entry.bonus + entry.commissionEarnings).toFixed(2));
    entry.taxDeduction = Number(((entry.grossPay * entry.taxRatePercent) / 100).toFixed(2));
    entry.netPay = Math.max(0, Number((entry.grossPay - entry.taxDeduction - entry.otherDeductions).toFixed(2)));
    if (prevNet !== entry.netPay) {
      recordDiff('netPay', `${entry.currency} ${prevNet}`, `${entry.currency} ${entry.netPay}`);
    }

    sheet.totalsByCurrency = computeSheetTotals(sheet.entries);
    updatedSheet = sheet;
    updatedEntrySnapshot = { ...entry };
  });

  if (!updatedSheet || !updatedEntrySnapshot) {
    res.status(404).json({ error: 'Payroll sheet or entry not found' });
    return;
  }

  if (diffs.length > 0) {
    const onlyStatus = diffs.every(d => d.field === 'status');
    appendPayrollAuditLogs([{
      id: `paylog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sheetId: updatedSheet.id,
      payPeriod: updatedSheet.payPeriod,
      periodLabel: updatedSheet.periodLabel,
      employeeId: updatedEntrySnapshot.employeeId,
      employeeName: updatedEntrySnapshot.employeeName,
      action: onlyStatus ? 'status_changed' : 'entry_updated',
      actorId: user.id,
      actorName: user.name,
      timestamp: new Date().toISOString(),
      changes: diffs,
      notes: `Modified ${updatedEntrySnapshot.employeeName} (${updatedSheet.periodLabel})`
    }]);
  }

  db.logAudit(user.name, 'UPDATE_PAYROLL_ENTRY', 'hrm', `Adjusted payroll line item for ${updatedEntrySnapshot.employeeName} in ${updatedSheet.periodLabel}`, user.id);

  res.json({ success: true, sheet: updatedSheet });
});

router.patch('/payroll/:sheetId/status', authenticateToken, requirePermission('hrm', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const { sheetId } = req.params;
  const { status } = req.body as { status?: 'draft' | 'approved' | 'paid' };
  const user = req.user!;

  if (!status || !['draft', 'approved', 'paid'].includes(status)) {
    res.status(400).json({ error: 'Status must be draft, approved, or paid.' });
    return;
  }

  let updatedSheet: HrmPayrollSheet | undefined;
  const perEmployeeLogs: PayrollAuditLogEntry[] = [];
  const nowIso = new Date().toISOString();

  db.update(d => {
    const sheet = (d.hrmPayrollSheets || []).find(s => s.id === sheetId);
    if (!sheet) return;
    const prevSheetStatus = sheet.status;
    sheet.status = status;
    sheet.entries = sheet.entries.map((e, idx) => {
      perEmployeeLogs.push({
        id: `paylog-${Date.now()}-${idx}`,
        sheetId: sheet.id,
        payPeriod: sheet.payPeriod,
        periodLabel: sheet.periodLabel,
        employeeId: e.employeeId,
        employeeName: e.employeeName,
        action: 'status_changed',
        actorId: user.id,
        actorName: user.name,
        timestamp: nowIso,
        changes: [
          { field: 'status', before: e.status || prevSheetStatus, after: status },
          { field: 'netPay', before: `${e.currency} ${e.netPay}`, after: `${e.currency} ${e.netPay}` }
        ],
        notes: `Batch payroll sheet transition to ${status.toUpperCase()}`
      });
      return {
        ...e,
        status,
        paidAt: status === 'paid' ? (e.paidAt || nowIso) : e.paidAt
      };
    });
    updatedSheet = sheet;
  });

  if (!updatedSheet) {
    res.status(404).json({ error: 'Payroll sheet not found' });
    return;
  }

  if (perEmployeeLogs.length > 0) {
    appendPayrollAuditLogs(perEmployeeLogs);
  }

  db.logAudit(user.name, 'UPDATE_PAYROLL_SHEET_STATUS', 'hrm', `Marked ${updatedSheet.periodLabel} payroll sheet as ${status}`, user.id);
  res.json({ success: true, sheet: updatedSheet });
});

router.delete('/payroll/:sheetId', authenticateToken, requirePermission('hrm', 'manage'), (req: AuthenticatedRequest, res: Response): void => {
  const { sheetId } = req.params;
  const user = req.user!;
  let removedSheet: HrmPayrollSheet | undefined;

  db.update(d => {
    if (!Array.isArray(d.hrmPayrollSheets)) return;
    const idx = d.hrmPayrollSheets.findIndex(s => s.id === sheetId);
    if (idx !== -1) {
      removedSheet = d.hrmPayrollSheets[idx];
      d.hrmPayrollSheets.splice(idx, 1);
    }
  });

  if (!removedSheet) {
    res.status(404).json({ error: 'Payroll sheet not found' });
    return;
  }

  const nowIso = new Date().toISOString();
  appendPayrollAuditLogs(
    removedSheet.entries.map((e, idx) => ({
      id: `paylog-del-${Date.now()}-${idx}`,
      sheetId: removedSheet!.id,
      payPeriod: removedSheet!.payPeriod,
      periodLabel: removedSheet!.periodLabel,
      employeeId: e.employeeId,
      employeeName: e.employeeName,
      action: 'deleted',
      actorId: user.id,
      actorName: user.name,
      timestamp: nowIso,
      changes: [{ field: 'status', before: e.status, after: 'deleted' }],
      notes: `Payroll sheet deleted by ${user.name}`
    }))
  );

  db.logAudit(user.name, 'DELETE_PAYROLL_SHEET', 'hrm', `Deleted payroll sheet for ${removedSheet.periodLabel}`, user.id);
  res.json({ success: true, message: `Deleted payroll sheet for ${removedSheet.periodLabel}.` });
});

// ---------------------------------------------------------------------------
// 6. Property Goal Tracker (Monthly Sales & Listing Targets per Employee)
// ---------------------------------------------------------------------------

function convertToBaseCurrency(
  amount: number,
  fromCurrency: string,
  baseCurrency: string,
  rates: Record<string, number>
): number {
  const from = (fromCurrency || baseCurrency || 'USD').toUpperCase();
  const base = (baseCurrency || 'USD').toUpperCase();
  if (from === base) return amount;
  const fromRate = rates[from] || 1;
  const baseRate = rates[base] || 1;
  if (!fromRate || !baseRate) return amount;
  // Convert from -> USD -> base
  const inUsd = amount / fromRate;
  return Math.round(inUsd * baseRate);
}

router.get('/goals', authenticateToken, requirePermission('hrm', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const monthFilter = typeof req.query.month === 'string' ? req.query.month.trim() : '';
  const employeeFilter = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';
  const baseCurrency = (data.companySettings.defaultCurrency || 'USD').toUpperCase();
  const rates = data.exchangeRates?.rates || {};
  const goals = Array.isArray(data.employeeGoals) ? data.employeeGoals : [];

  const filteredGoals = goals.filter(g => {
    if (monthFilter && monthFilter !== 'all' && g.month !== monthFilter) return false;
    if (employeeFilter && employeeFilter !== 'all' && g.employeeId !== employeeFilter) return false;
    return true;
  });

  const progressList: EmployeePropertyGoalProgress[] = filteredGoals.map(goal => {
    const emp = data.hrmEmployees.find(e => e.id === goal.employeeId);
    const empUserId = emp?.userId;

    // 1. Assigned listings created/published in the target month + total active portfolio count
    const assignedProps = data.properties.filter(p => {
      if (p.assignedEmployeeId === goal.employeeId) return true;
      if (empUserId && p.contactAgentId === empUserId) return true;
      return false;
    });
    const monthListings = assignedProps.filter(p => {
      const createdMatch = (p.createdAt || '').startsWith(goal.month);
      const pubMatch = (p.publicationDate || '').startsWith(goal.month);
      return createdMatch || pubMatch;
    });

    // 2. Completed deals closed in the target month (normalized to baseCurrency)
    const empDeals = data.financeDeals.filter(d => {
      const isEmpMatch =
        d.agentUserId === goal.employeeId ||
        (empUserId && d.agentUserId === empUserId) ||
        (emp?.fullName && d.agentName?.toLowerCase() === emp.fullName.toLowerCase());
      if (!isEmpMatch) return false;
      if (d.status !== 'completed') return false;
      return d.month === goal.month || (d.recordedDate || '').startsWith(goal.month);
    });

    const actualSalesVolume = empDeals.reduce((sum, d) => {
      const val = Number(d.transactionValue || 0);
      return sum + convertToBaseCurrency(val, d.currency || baseCurrency, goal.currency || baseCurrency, rates);
    }, 0);

    const actualListingsCount = monthListings.length;
    const actualClosedDeals = empDeals.length;

    const salesProgressPercent =
      goal.targetSalesVolume > 0
        ? Math.min(100, Math.round((actualSalesVolume / goal.targetSalesVolume) * 100))
        : 100;
    const listingsProgressPercent =
      goal.targetListingsCount > 0
        ? Math.min(100, Math.round((actualListingsCount / goal.targetListingsCount) * 100))
        : 100;

    const overallProgressPercent = Math.round((salesProgressPercent + listingsProgressPercent) / 2);

    let status: EmployeePropertyGoalProgress['status'] = 'on_track';
    if (salesProgressPercent >= 100 && listingsProgressPercent >= 100) {
      status = 'achieved';
    } else if (overallProgressPercent < 50) {
      status = 'at_risk';
    }

    return {
      ...goal,
      employeeName: emp?.fullName || goal.employeeName,
      department: emp?.department || goal.department,
      designation: emp?.designation || goal.designation,
      actualSalesVolume,
      actualListingsCount,
      actualClosedDeals,
      totalAssignedListings: assignedProps.length,
      salesProgressPercent,
      listingsProgressPercent,
      overallProgressPercent,
      status
    };
  });

  progressList.sort((a, b) => b.month.localeCompare(a.month) || b.overallProgressPercent - a.overallProgressPercent);

  const summary = {
    totalGoals: progressList.length,
    achievedCount: progressList.filter(g => g.status === 'achieved').length,
    atRiskCount: progressList.filter(g => g.status === 'at_risk').length,
    averageProgress:
      progressList.length > 0
        ? Math.round(progressList.reduce((s, g) => s + g.overallProgressPercent, 0) / progressList.length)
        : 0,
    totalTargetSales: progressList.reduce((s, g) => s + g.targetSalesVolume, 0),
    totalActualSales: progressList.reduce((s, g) => s + g.actualSalesVolume, 0),
    totalTargetListings: progressList.reduce((s, g) => s + g.targetListingsCount, 0),
    totalActualListings: progressList.reduce((s, g) => s + g.actualListingsCount, 0)
  };

  res.json({ goals: progressList, summary, baseCurrency });
});

router.post('/goals', authenticateToken, requirePermission('hrm', 'update'), (req: AuthenticatedRequest, res: Response): void => {
  const {
    id,
    employeeId,
    month,
    targetSalesVolume,
    targetListingsCount,
    targetClosedDeals,
    currency,
    notes
  } = req.body as Record<string, unknown>;
  const user = req.user!;

  const cleanEmpId = sanitizePlainText(employeeId, 80);
  const cleanMonth = sanitizePlainText(month, 10);
  if (!cleanEmpId || !/^\d{4}-\d{2}$/.test(cleanMonth)) {
    res.status(400).json({ error: 'Valid employeeId and month (YYYY-MM) are required.' });
    return;
  }

  const salesNum = Number(targetSalesVolume);
  const listingsNum = Number(targetListingsCount);
  const dealsNum = targetClosedDeals !== undefined && targetClosedDeals !== '' ? Number(targetClosedDeals) : undefined;

  if (!Number.isFinite(salesNum) || salesNum < 0 || !Number.isFinite(listingsNum) || listingsNum < 0) {
    res.status(400).json({ error: 'Target sales volume and listings count must be valid non-negative numbers.' });
    return;
  }
  if (dealsNum !== undefined && (!Number.isFinite(dealsNum) || dealsNum < 0)) {
    res.status(400).json({ error: 'Target closed deals must be a valid non-negative number.' });
    return;
  }

  const data = db.get();
  const employee = data.hrmEmployees.find(e => e.id === cleanEmpId);
  if (!employee) {
    res.status(404).json({ error: 'Selected employee was not found in the directory.' });
    return;
  }

  const baseCurrency = sanitizePlainText(currency, 10).toUpperCase() || (data.companySettings.defaultCurrency || 'USD').toUpperCase();
  const cleanNotes = sanitizePlainText(notes, 400);
  const nowIso = new Date().toISOString();
  let savedGoal: EmployeePropertyGoal | undefined;
  let actionLabel = 'CREATE_PROPERTY_GOAL';

  db.update(d => {
    if (!Array.isArray(d.employeeGoals)) d.employeeGoals = [];
    const cleanId = sanitizePlainText(id, 80);
    const existingIdx = cleanId
      ? d.employeeGoals.findIndex(g => g.id === cleanId)
      : d.employeeGoals.findIndex(g => g.employeeId === cleanEmpId && g.month === cleanMonth);

    if (existingIdx !== -1) {
      actionLabel = 'UPDATE_PROPERTY_GOAL';
      const existing = d.employeeGoals[existingIdx];
      savedGoal = {
        ...existing,
        employeeId: employee.id,
        employeeName: employee.fullName,
        department: employee.department,
        designation: employee.designation,
        month: cleanMonth,
        targetSalesVolume: Math.round(salesNum),
        targetListingsCount: Math.round(listingsNum),
        targetClosedDeals: dealsNum !== undefined ? Math.round(dealsNum) : existing.targetClosedDeals,
        currency: baseCurrency,
        notes: cleanNotes || undefined,
        updatedAt: nowIso
      };
      d.employeeGoals[existingIdx] = savedGoal;
    } else {
      savedGoal = {
        id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        employeeId: employee.id,
        employeeName: employee.fullName,
        department: employee.department,
        designation: employee.designation,
        month: cleanMonth,
        targetSalesVolume: Math.round(salesNum),
        targetListingsCount: Math.round(listingsNum),
        targetClosedDeals: dealsNum !== undefined ? Math.round(dealsNum) : undefined,
        currency: baseCurrency,
        notes: cleanNotes || undefined,
        createdById: user.id,
        createdByName: user.name,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      d.employeeGoals.unshift(savedGoal);
    }
  });

  db.logAudit(
    user.name,
    actionLabel,
    'hrm',
    `${actionLabel === 'CREATE_PROPERTY_GOAL' ? 'Set' : 'Updated'} ${cleanMonth} targets for ${employee.fullName} (${baseCurrency} ${Math.round(salesNum).toLocaleString()}, ${Math.round(listingsNum)} listings)`,
    user.id
  );

  res.json({ success: true, goal: savedGoal });
});

router.delete('/goals/:id', authenticateToken, (req: AuthenticatedRequest, res: Response): void => {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const canDeleteGoal =
    userHasPermission(user, 'hrm', 'delete') ||
    userHasPermission(user, 'hrm', 'manage') ||
    (userHasPermission(user, 'hrm', 'update') && user.role === 'Manager');

  if (!canDeleteGoal) {
    res.status(403).json({ error: 'Permission denied to remove employee property targets.' });
    return;
  }

  const { id } = req.params;
  let removed: EmployeePropertyGoal | undefined;

  db.update(d => {
    if (!Array.isArray(d.employeeGoals)) return;
    const idx = d.employeeGoals.findIndex(g => g.id === id);
    if (idx !== -1) {
      removed = d.employeeGoals[idx];
      d.employeeGoals.splice(idx, 1);
    }
  });

  if (!removed) {
    res.status(404).json({ error: 'Employee property goal not found.' });
    return;
  }

  db.logAudit(
    user.name,
    'DELETE_PROPERTY_GOAL',
    'hrm',
    `Removed ${removed.month} property goal for ${removed.employeeName}`,
    user.id
  );

  res.json({ success: true, message: 'Employee property goal removed.' });
});

// ---------------------------------------------------------------------------
// 7. Interactive Staff Activity Map (Assignments & Client Visits)
// ---------------------------------------------------------------------------

const CITY_COORDINATE_FALLBACKS: Array<{ match: string; lat: number; lng: number; country: string }> = [
  { match: 'perth', lat: -31.9505, lng: 115.8605, country: 'Australia' },
  { match: 'cottesloe', lat: -31.9934, lng: 115.7534, country: 'Australia' },
  { match: 'margaret river', lat: -33.9536, lng: 115.0739, country: 'Australia' },
  { match: 'sydney', lat: -33.8688, lng: 151.2093, country: 'Australia' },
  { match: 'melbourne', lat: -37.8136, lng: 144.9631, country: 'Australia' },
  { match: 'london', lat: 51.5074, lng: -0.1278, country: 'United Kingdom' },
  { match: 'dubai', lat: 25.2048, lng: 55.2708, country: 'United Arab Emirates' },
  { match: 'new york', lat: 40.7128, lng: -74.006, country: 'United States' },
  { match: 'manhattan', lat: 40.758, lng: -73.9855, country: 'United States' },
  { match: 'singapore', lat: 1.3521, lng: 103.8198, country: 'Singapore' },
  { match: 'karachi', lat: 24.8607, lng: 67.0011, country: 'Pakistan' },
  { match: 'lahore', lat: 31.5204, lng: 74.3587, country: 'Pakistan' },
  { match: 'islamabad', lat: 33.6844, lng: 73.0479, country: 'Pakistan' },
  { match: 'paris', lat: 48.8566, lng: 2.3522, country: 'France' },
  { match: 'tokyo', lat: 35.6762, lng: 139.6503, country: 'Japan' }
];

function resolveFallbackCoordinates(locationText?: string): { latitude: number; longitude: number; city: string; country: string } | null {
  if (!locationText) return null;
  const lower = locationText.toLowerCase();
  const hit = CITY_COORDINATE_FALLBACKS.find(c => lower.includes(c.match));
  if (!hit) return null;
  return {
    latitude: hit.lat,
    longitude: hit.lng,
    city: hit.match.replace(/\b\w/g, ch => ch.toUpperCase()),
    country: hit.country
  };
}

router.get('/activity-map', authenticateToken, requirePermission('hrm', 'read'), (req: AuthenticatedRequest, res: Response): void => {
  const data = db.get();
  const events: StaffActivityMapEvent[] = [];

  const findEmployee = (empId?: string, userId?: string, name?: string): HrmEmployee | undefined => {
    if (empId) {
      const byId = data.hrmEmployees.find(e => e.id === empId);
      if (byId) return byId;
    }
    if (userId) {
      const byUser = data.hrmEmployees.find(e => e.userId === userId);
      if (byUser) return byUser;
    }
    if (name) {
      const lower = name.toLowerCase();
      const byName = data.hrmEmployees.find(e => e.fullName.toLowerCase() === lower);
      if (byName) return byName;
    }
    return undefined;
  };

  // 1. Property Assignment Clusters
  data.properties.forEach((prop, idx) => {
    const emp = findEmployee(prop.assignedEmployeeId, prop.contactAgentId, prop.assignedEmployeeName);
    if (!emp) return;

    let lat = typeof prop.coordinates?.lat === 'number' && Number.isFinite(prop.coordinates.lat) ? prop.coordinates.lat : undefined;
    let lng = typeof prop.coordinates?.lng === 'number' && Number.isFinite(prop.coordinates.lng) ? prop.coordinates.lng : undefined;
    if (lat === undefined || lng === undefined || (lat === 0 && lng === 0)) {
      const fallback = resolveFallbackCoordinates(`${prop.city} ${prop.country}`);
      if (!fallback) return;
      lat = fallback.latitude;
      lng = fallback.longitude;
    }

    events.push({
      id: `act-prop-${prop.id}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      activityType: 'property_assignment',
      title: prop.title,
      subtitle: `${prop.city}, ${prop.country} · Assigned Mandate`,
      propertyId: prop.id,
      propertyTitle: prop.title,
      propertyRef: prop.refNumber,
      city: prop.city,
      country: prop.country,
      latitude: lat,
      longitude: lng + idx * 0.0001,
      status: prop.availabilityStatus || prop.status,
      date: prop.updatedAt || prop.createdAt,
      price: prop.originalPrice ?? prop.price,
      currency: prop.originalCurrency || prop.currency || 'USD'
    });
  });

  // 2. Client Visits from Scheduled Viewing Appointments
  data.appointments.forEach((appt, idx) => {
    const prop = data.properties.find(p => p.id === appt.propertyId);
    const emp = findEmployee(prop?.assignedEmployeeId, appt.agentUserId, appt.agentName || prop?.assignedEmployeeName);
    if (!emp) return;

    let lat = prop?.coordinates?.lat;
    let lng = prop?.coordinates?.lng;
    let city = prop?.city || 'Global Office';
    let country = prop?.country || '';

    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      const fallback = resolveFallbackCoordinates(`${city} ${appt.propertyTitle}`);
      if (!fallback) return;
      lat = fallback.latitude;
      lng = fallback.longitude;
      city = fallback.city;
      country = fallback.country;
    }

    const offset = 0.0012 * ((idx % 5) + 1);
    events.push({
      id: `act-appt-${appt.id}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      activityType: 'client_visit',
      title: `Client Viewing: ${appt.clientName}`,
      subtitle: `${appt.propertyTitle} · ${appt.scheduledDate} ${appt.scheduledTime}`,
      propertyId: prop?.id,
      propertyTitle: appt.propertyTitle,
      propertyRef: prop?.refNumber,
      city,
      country,
      latitude: lat + offset,
      longitude: lng - offset,
      status: appt.status,
      date: appt.scheduledDate || appt.createdAt,
      clientName: appt.clientName
    });
  });

  // 3. Client Visits from CRM Viewing-Scheduled Leads (avoid duplicating exact same property+client pair)
  data.inquiries.forEach((lead, idx) => {
    if (lead.status !== 'viewing_scheduled' && lead.status !== 'negotiation' && lead.status !== 'won') {
      return;
    }
    const alreadyCovered = events.some(
      ev => ev.activityType === 'client_visit' && ev.propertyId === lead.propertyId && ev.clientName === lead.name
    );
    if (alreadyCovered) return;

    const prop = lead.propertyId ? data.properties.find(p => p.id === lead.propertyId) : undefined;
    const emp = findEmployee(prop?.assignedEmployeeId, lead.assignedToUserId, lead.assignedToName);
    if (!emp) return;

    let lat = prop?.coordinates?.lat;
    let lng = prop?.coordinates?.lng;
    let city = prop?.city || 'Global';
    let country = prop?.country || '';

    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      const fallback = resolveFallbackCoordinates(`${city} ${lead.propertyTitle || ''}`);
      if (!fallback) return;
      lat = fallback.latitude;
      lng = fallback.longitude;
      city = fallback.city;
      country = fallback.country;
    }

    const offset = -0.0014 * ((idx % 4) + 1);
    events.push({
      id: `act-lead-${lead.id}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      activityType: 'client_visit',
      title: `Client Engagement: ${lead.name}`,
      subtitle: `${lead.propertyTitle || 'Private Advisory'} · ${lead.status.replace('_', ' ')}`,
      propertyId: prop?.id,
      propertyTitle: lead.propertyTitle,
      propertyRef: prop?.refNumber,
      city,
      country,
      latitude: lat + offset,
      longitude: lng + offset,
      status: lead.status,
      date: lead.updatedAt || lead.createdAt,
      clientName: lead.name
    });
  });

  events.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const summaryMap = new Map<string, StaffActivityMapSummary>();
  data.hrmEmployees.forEach(emp => {
    summaryMap.set(emp.id, {
      employeeId: emp.id,
      employeeName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      assignmentCount: 0,
      visitCount: 0,
      totalActivities: 0,
      latestDate: '',
      primaryCity: undefined
    });
  });

  events.forEach(ev => {
    const s = summaryMap.get(ev.employeeId);
    if (!s) return;
    if (ev.activityType === 'property_assignment') s.assignmentCount += 1;
    else s.visitCount += 1;
    s.totalActivities += 1;
    if (!s.primaryCity && ev.city) s.primaryCity = ev.city;
    if (!s.latestDate || ev.date > s.latestDate) s.latestDate = ev.date;
  });

  const summaries = Array.from(summaryMap.values()).sort((a, b) => b.totalActivities - a.totalActivities);

  res.json({ events, summaries });
});

export default router;
