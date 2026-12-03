import React, { useState, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import {
  Plus,
  Download,
  FileText,
  DollarSign,
  CreditCard,
  X,
  BarChart3,
  Edit,
  Trash2,
  Tag,
  Search,
  PieChart
} from 'lucide-react';
import { api, downloadAuthenticatedFile } from '../../lib/api.ts';
import { useCompany } from '../../context/CompanyContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { Property, User, FinanceDeal, FinanceExpense, ExpenseCategoryDef } from '../../types/index.ts';

interface AdminFinanceManagerProps {
  financeData: any;
  properties: Property[];
  usersList: User[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

interface MonthlyCategoryStat {
  id: string;
  label: string;
  color: string;
  count: number;
  baseAmount: number;
  percent: number;
  nativeBreakdown: Record<string, number>;
}

function renderExpenseChartsToDataUrls(
  stats: MonthlyCategoryStat[],
  totalBase: number,
  baseCurrency: string
): { barDataUrl: string; donutDataUrl: string } | null {
  if (typeof document === 'undefined' || stats.length === 0) return null;

  // 1. Horizontal Category Breakdown Bar Chart (High-DPI)
  const barCanvas = document.createElement('canvas');
  barCanvas.width = 960;
  barCanvas.height = Math.max(320, stats.length * 64 + 90);
  const bCtx = barCanvas.getContext('2d');
  if (!bCtx) return null;

  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(0, 0, barCanvas.width, barCanvas.height);

  bCtx.fillStyle = '#1c1917';
  bCtx.font = 'bold 24px sans-serif';
  bCtx.fillText(`Spending by Category (${baseCurrency})`, 28, 38);

  const maxAmount = Math.max(1, ...stats.map(s => s.baseAmount));
  const labelW = 250;
  const rightPad = 175;
  const plotW = barCanvas.width - labelW - rightPad - 28;

  stats.forEach((row, idx) => {
    const y = 70 + idx * 62;
    bCtx.fillStyle = '#292524';
    bCtx.font = '600 18px sans-serif';
    bCtx.fillText(row.label.slice(0, 24), 28, y + 24);

    // Track
    bCtx.fillStyle = '#f5f5f4';
    bCtx.fillRect(labelW, y + 6, plotW, 24);

    // Bar
    const w = Math.max(6, Math.round((row.baseAmount / maxAmount) * plotW));
    bCtx.fillStyle = row.color || '#d97706';
    bCtx.fillRect(labelW, y + 6, w, 24);

    // Value label
    bCtx.fillStyle = '#1c1917';
    bCtx.font = 'bold 16px monospace';
    const valStr = `${baseCurrency} ${Math.round(row.baseAmount).toLocaleString()} (${row.percent.toFixed(1)}%)`;
    bCtx.fillText(valStr, labelW + plotW + 14, y + 24);
  });

  // 2. Donut Chart (High-DPI)
  const donutCanvas = document.createElement('canvas');
  donutCanvas.width = 560;
  donutCanvas.height = 420;
  const dCtx = donutCanvas.getContext('2d');
  if (!dCtx) return null;

  dCtx.fillStyle = '#ffffff';
  dCtx.fillRect(0, 0, donutCanvas.width, donutCanvas.height);

  dCtx.fillStyle = '#1c1917';
  dCtx.font = 'bold 22px sans-serif';
  dCtx.fillText('Category Share Breakdown', 24, 34);

  const cx = 170;
  const cy = 225;
  const outerR = 128;
  const innerR = 68;
  let startAngle = -Math.PI / 2;

  stats.forEach(row => {
    const slice = totalBase > 0 ? (row.baseAmount / totalBase) * Math.PI * 2 : 0;
    if (slice <= 0) return;
    dCtx.beginPath();
    dCtx.moveTo(cx, cy);
    dCtx.arc(cx, cy, outerR, startAngle, startAngle + slice);
    dCtx.closePath();
    dCtx.fillStyle = row.color || '#d97706';
    dCtx.fill();
    startAngle += slice;
  });

  // Inner Donut Hole
  dCtx.beginPath();
  dCtx.arc(cx, cy, innerR, 0, Math.PI * 2);
  dCtx.fillStyle = '#ffffff';
  dCtx.fill();

  dCtx.fillStyle = '#78716c';
  dCtx.font = 'bold 13px sans-serif';
  dCtx.textAlign = 'center';
  dCtx.fillText('TOTAL SPEND', cx, cy - 8);
  dCtx.fillStyle = '#1c1917';
  dCtx.font = 'bold 20px monospace';
  dCtx.fillText(`${baseCurrency} ${Math.round(totalBase).toLocaleString()}`, cx, cy + 18);
  dCtx.textAlign = 'left';

  // Legend
  stats.slice(0, 9).forEach((row, idx) => {
    const ly = 88 + idx * 34;
    dCtx.fillStyle = row.color || '#d97706';
    dCtx.fillRect(326, ly, 16, 16);
    dCtx.fillStyle = '#1c1917';
    dCtx.font = '600 15px sans-serif';
    dCtx.fillText(`${row.label.slice(0, 18)} (${row.percent.toFixed(0)}%)`, 350, ly + 13);
  });

  return {
    barDataUrl: barCanvas.toDataURL('image/png'),
    donutDataUrl: donutCanvas.toDataURL('image/png')
  };
}

export const AdminFinanceManager: React.FC<AdminFinanceManagerProps> = ({
  financeData,
  properties,
  usersList,
  onRefresh,
  onNotify
}) => {
  const {
    selectedCurrency,
    formatPrice,
    formatOriginalPrice,
    convertPrice,
    currencies,
    settings,
    expenseCategories: ctxExpenseCategories,
    refreshSettings
  } = useCompany();
  const { hasPermission } = useAuth();

  const [showDealModal, setShowDealModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showMonthlyReportModal, setShowMonthlyReportModal] = useState(false);
  const [reportMonth, setReportMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [editingExpense, setEditingExpense] = useState<FinanceExpense | null>(null);
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = useState<string | null>(null);
  const [paymentDeal, setPaymentDeal] = useState<FinanceDeal | null>(null);
  const [saving, setSaving] = useState(false);

  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCatFilter, setExpenseCatFilter] = useState('all');

  const categoriesList: ExpenseCategoryDef[] =
    financeData?.expenseCategories?.length ? financeData.expenseCategories : ctxExpenseCategories;

  const [newCatForm, setNewCatForm] = useState({ label: '', color: '#d97706' });
  const [catEdits, setCatEdits] = useState<Record<string, { label: string; color: string }>>({});

  const [dealForm, setDealForm] = useState({
    propertyId: '',
    propertyTitle: '',
    dealType: 'sale',
    clientName: '',
    agentUserId: '',
    currency: settings?.defaultCurrency || 'USD',
    transactionValue: '',
    commissionPercentage: '2.5',
    agentCommissionRate: '40',
    paidAmount: '',
    status: 'completed',
    recordedDate: new Date().toISOString().split('T')[0],
    notes: ''
  });

  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: categoriesList[0]?.id || 'marketing',
    amount: '',
    currency: settings?.defaultCurrency || 'USD',
    date: new Date().toISOString().split('T')[0],
    notes: ''
  });

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    method: 'wire_transfer',
    reference: '',
    paidAt: new Date().toISOString().split('T')[0],
    notes: ''
  });

  const agents = usersList.filter(u =>
    ['Sales Agent', 'Super Admin', 'Admin', 'Manager'].includes(u.role) && u.isActive
  );

  const baseCurrency = financeData?.baseCurrency || settings?.defaultCurrency || 'USD';
  const displayCurrency = (selectedCurrency || baseCurrency).toUpperCase();
  const metrics = financeData?.metrics || {};
  const deals: FinanceDeal[] = financeData?.deals || [];
  const expenses: FinanceExpense[] = financeData?.expenses || [];
  const timeline = financeData?.timeline || [];
  const nativeTotals = financeData?.totalsByOriginalCurrency || [];

  const availableExpenseMonths = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach(ex => {
      const m = ex.month || (ex.date ? ex.date.slice(0, 7) : '');
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    });
    const currentMonth = new Date().toISOString().slice(0, 7);
    set.add(currentMonth);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [expenses]);

  const getCategoryMeta = (catId: string): ExpenseCategoryDef => {
    return (
      categoriesList.find(c => c.id === catId) || {
        id: catId,
        label: catId.replace(/_/g, ' '),
        color: '#78716c'
      }
    );
  };

  const monthlyReportData = useMemo(() => {
    const scopedExpenses =
      reportMonth === 'all'
        ? expenses
        : expenses.filter(ex => (ex.month || ex.date?.slice(0, 7)) === reportMonth);

    const bucketMap = new Map<string, MonthlyCategoryStat>();
    categoriesList.forEach(c => {
      bucketMap.set(c.id, {
        id: c.id,
        label: c.label,
        color: c.color || '#d97706',
        count: 0,
        baseAmount: 0,
        percent: 0,
        nativeBreakdown: {}
      });
    });

    let totalBase = 0;
    const totalByNative: Record<string, number> = {};

    scopedExpenses.forEach(ex => {
      const meta = getCategoryMeta(ex.category);
      const cur = (ex.currency || baseCurrency).toUpperCase();
      const converted = convertPrice(Number(ex.amount) || 0, cur, displayCurrency);
      totalBase += converted;
      totalByNative[cur] = (totalByNative[cur] || 0) + (Number(ex.amount) || 0);

      if (!bucketMap.has(meta.id)) {
        bucketMap.set(meta.id, {
          id: meta.id,
          label: meta.label,
          color: meta.color || '#78716c',
          count: 0,
          baseAmount: 0,
          percent: 0,
          nativeBreakdown: {}
        });
      }
      const stat = bucketMap.get(meta.id)!;
      stat.count += 1;
      stat.baseAmount += converted;
      stat.nativeBreakdown[cur] = (stat.nativeBreakdown[cur] || 0) + (Number(ex.amount) || 0);
    });

    const stats = Array.from(bucketMap.values())
      .filter(s => s.count > 0 || reportMonth === 'all')
      .map(s => ({
        ...s,
        percent: totalBase > 0 ? (s.baseAmount / totalBase) * 100 : 0
      }))
      .sort((a, b) => b.baseAmount - a.baseAmount);

    return {
      scopedExpenses: [...scopedExpenses].sort((a, b) => b.date.localeCompare(a.date)),
      stats,
      activeStats: stats.filter(s => s.count > 0),
      totalBase,
      totalByNative
    };
  }, [expenses, categoriesList, reportMonth, baseCurrency, displayCurrency, convertPrice]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter(ex => {
      if (expenseCatFilter !== 'all' && ex.category !== expenseCatFilter) return false;
      if (!expenseSearch.trim()) return true;
      const q = expenseSearch.toLowerCase();
      return (
        ex.title.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        (ex.notes || '').toLowerCase().includes(q)
      );
    });
  }, [expenses, expenseCatFilter, expenseSearch]);

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.recordFinanceDeal(dealForm);
      setShowDealModal(false);
      setDealForm({
        propertyId: '',
        propertyTitle: '',
        dealType: 'sale',
        clientName: '',
        agentUserId: '',
        currency: settings?.defaultCurrency || 'USD',
        transactionValue: '',
        commissionPercentage: '2.5',
        agentCommissionRate: '40',
        paidAmount: '',
        status: 'completed',
        recordedDate: new Date().toISOString().split('T')[0],
        notes: ''
      });
      onNotify('success', 'Deal recorded with original transaction currency preserved.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to record deal');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentDeal) return;
    setSaving(true);
    try {
      await api.recordDealPayment(paymentDeal.id, paymentForm);
      setPaymentDeal(null);
      setPaymentForm({
        amount: '',
        method: 'wire_transfer',
        reference: '',
        paidAt: new Date().toISOString().split('T')[0],
        notes: ''
      });
      onNotify('success', 'Installment payment recorded.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Payment failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingExpense) {
        await api.updateFinanceExpense(editingExpense.id, {
          title: expenseForm.title,
          category: expenseForm.category,
          amount: Number(expenseForm.amount),
          currency: expenseForm.currency,
          date: expenseForm.date,
          notes: expenseForm.notes
        });
        onNotify('success', 'Expense record updated.');
      } else {
        await api.recordFinanceExpense(expenseForm);
        onNotify('success', 'Expense recorded.');
      }
      setShowExpenseModal(false);
      setEditingExpense(null);
      setExpenseForm({
        title: '',
        category: categoriesList[0]?.id || 'marketing',
        amount: '',
        currency: settings?.defaultCurrency || 'USD',
        date: new Date().toISOString().split('T')[0],
        notes: ''
      });
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  const handleInlineCategoryChange = async (expenseId: string, newCatId: string) => {
    try {
      await api.updateFinanceExpense(expenseId, { category: newCatId });
      onNotify('success', 'Expense category updated.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to change expense category');
    }
  };

  const handleDeleteExpense = async () => {
    if (!confirmDeleteExpenseId) return;
    setSaving(true);
    try {
      await api.deleteFinanceExpense(confirmDeleteExpenseId);
      setConfirmDeleteExpenseId(null);
      onNotify('success', 'Expense record removed.');
      await onRefresh();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to delete expense');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatForm.label.trim()) return;
    setSaving(true);
    try {
      await api.createExpenseCategory({
        label: newCatForm.label.trim(),
        color: newCatForm.color
      });
      setNewCatForm({ label: '', color: '#d97706' });
      await Promise.all([refreshSettings(), onRefresh()]);
      onNotify('success', 'Expense category added.');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to add category');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategoryEdit = async (cat: ExpenseCategoryDef) => {
    const draft = catEdits[cat.id];
    if (!draft || !draft.label.trim()) return;
    setSaving(true);
    try {
      await api.updateExpenseCategory(cat.id, {
        label: draft.label.trim(),
        color: draft.color
      });
      await Promise.all([refreshSettings(), onRefresh()]);
      onNotify('success', `Updated category "${draft.label}".`);
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to update category');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: ExpenseCategoryDef) => {
    setSaving(true);
    try {
      const res = await api.deleteExpenseCategory(cat.id);
      await Promise.all([refreshSettings(), onRefresh()]);
      onNotify('success', res.message || `Removed category "${cat.label}".`);
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to remove category');
    } finally {
      setSaving(false);
    }
  };

  const openEditExpenseModal = (ex: FinanceExpense) => {
    setEditingExpense(ex);
    setExpenseForm({
      title: ex.title,
      category: ex.category,
      amount: String(ex.amount),
      currency: ex.currency || settings?.defaultCurrency || 'USD',
      date: ex.date,
      notes: ex.notes || ''
    });
    setShowExpenseModal(true);
  };

  const handleExportCsv = async () => {
    try {
      await downloadAuthenticatedFile('/api/finance/export/csv', `finance-deals-${Date.now()}.csv`);
      onNotify('success', 'Finance CSV report downloaded.');
    } catch (err: any) {
      onNotify('error', err.message || 'CSV export failed');
    }
  };

  const handleExportPdfReport = () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    doc.setFillColor(23, 23, 23);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(245, 158, 11);
    doc.setFontSize(16);
    doc.text(settings?.companyName || 'Global Real Estate Platform', 14, 14);
    doc.setTextColor(220, 220, 220);
    doc.setFontSize(10);
    doc.text(`Financial & Commission Ledger Summary (${displayCurrency} Normalized + Native Currencies)`, 14, 21);

    let y = 38;
    doc.setTextColor(23, 23, 23);
    doc.setFontSize(11);
    doc.text(`Gross Transaction Volume: ${formatPrice(metrics.totalTransactionValue || 0, undefined, baseCurrency)}`, 14, y);
    y += 7;
    doc.text(`Company Commission Revenue: ${formatPrice(metrics.totalCompanyRevenue || 0, undefined, baseCurrency)}`, 14, y);
    y += 7;
    doc.text(`Agent Commission Splits: ${formatPrice(metrics.totalAgentCommissions || 0, undefined, baseCurrency)}`, 14, y);
    y += 7;
    doc.text(`Collected Payments: ${formatPrice(metrics.totalCollectedPayments || 0, undefined, baseCurrency)} | Outstanding: ${formatPrice(metrics.totalOutstandingAmount || 0, undefined, baseCurrency)}`, 14, y);
    y += 7;
    doc.text(`Recorded Expenses: ${formatPrice(metrics.totalExpenses || 0, undefined, baseCurrency)} | Net Profit: ${formatPrice(metrics.netProfit || 0, undefined, baseCurrency)}`, 14, y);
    y += 12;

    doc.setFontSize(12);
    doc.text('Recorded Deals (Original Transaction Currencies Preserved)', 14, y);
    y += 8;
    doc.setFontSize(9);

    deals.forEach((d, idx) => {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      const line = `${idx + 1}. ${d.propertyTitle} | ${d.clientName} | ${d.agentName} | ${d.currency} ${d.transactionValue.toLocaleString()} (Comm: ${d.currency} ${d.companyRevenue.toLocaleString()}) [${d.paymentStatus || 'paid'}]`;
      doc.text(line.slice(0, 110), 14, y);
      y += 6;
    });

    doc.save(`finance-report-${new Date().toISOString().split('T')[0]}.pdf`);
    onNotify('success', 'PDF Finance Report generated.');
  };

  const handleGenerateMonthlyExpensePdf = () => {
    const { scopedExpenses, activeStats, totalBase, totalByNative } = monthlyReportData;
    if (scopedExpenses.length === 0) {
      onNotify('error', 'No expenses recorded for the selected period.');
      return;
    }

    const periodTitle =
      reportMonth === 'all'
        ? 'All Recorded Months'
        : new Date(`${reportMonth}-01T00:00:00Z`).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC'
          });

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 14;

    // Header Banner
    doc.setFillColor(20, 18, 16);
    doc.rect(0, 0, pageW, 30, 'F');
    doc.setTextColor(245, 158, 11);
    doc.setFont('times', 'bold');
    doc.setFontSize(16);
    doc.text(settings?.companyName || 'Global Real Estate Advisory', margin, 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(225, 225, 225);
    doc.text(`Automated Monthly Expense Summary & Category Breakdown — ${periodTitle}`, margin, 21);
    doc.text(`Generated ${new Date().toLocaleDateString()}`, pageW - margin, 21, { align: 'right' });

    let y = 39;
    // KPI Strip
    doc.setFillColor(251, 248, 240);
    doc.setDrawColor(231, 229, 228);
    doc.roundedRect(margin, y, pageW - margin * 2, 18, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text(`TOTAL SPENDING (${displayCurrency})`, margin + 5, y + 6);
    doc.text('EXPENSE ENTRIES', margin + 74, y + 6);
    doc.text('ACTIVE CATEGORIES', margin + 128, y + 6);

    doc.setFontSize(13);
    doc.setTextColor(23, 23, 23);
    doc.text(formatOriginalPrice(Math.round(totalBase), displayCurrency), margin + 5, y + 13.5);
    doc.text(String(scopedExpenses.length), margin + 74, y + 13.5);
    doc.text(String(activeStats.length), margin + 128, y + 13.5);
    y += 23;

    const nativeList = Object.entries(totalByNative)
      .map(([c, amt]) => `${c} ${amt.toLocaleString()}`)
      .join('  •  ');
    if (nativeList) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(87, 83, 78);
      doc.text(`Native Currency Totals: ${nativeList}`, margin, y);
      y += 6;
    }

    // Embedded High-DPI Graphical Charts
    const charts = renderExpenseChartsToDataUrls(activeStats, totalBase, displayCurrency);
    if (charts) {
      const barH = Math.min(72, Math.max(46, activeStats.length * 10 + 18));
      doc.addImage(charts.barDataUrl, 'PNG', margin, y, pageW - margin * 2, barH);
      y += barH + 5;

      if (y + 72 > 275) {
        doc.addPage();
        y = 18;
      }
      doc.addImage(charts.donutDataUrl, 'PNG', margin, y, 130, 96);
      y += 102;
    }

    // Category Breakdown Table
    if (y > 240) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(23, 23, 23);
    doc.text('Category Breakdown Summary', margin, y);
    y += 5;

    doc.setFillColor(244, 244, 245);
    doc.rect(margin, y, pageW - margin * 2, 7, 'F');
    doc.setFontSize(8);
    doc.setTextColor(60, 56, 52);
    doc.text('Category', margin + 4, y + 4.8);
    doc.text('Items', margin + 88, y + 4.8);
    doc.text(`Total (${displayCurrency})`, margin + 114, y + 4.8);
    doc.text('Share %', pageW - margin - 4, y + 4.8, { align: 'right' });
    y += 8.5;

    activeStats.forEach(stat => {
      if (y > 275) {
        doc.addPage();
        y = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(23, 23, 23);
      doc.text(stat.label.slice(0, 42), margin + 4, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(stat.count), margin + 88, y);
      doc.text(formatOriginalPrice(Math.round(stat.baseAmount), displayCurrency), margin + 114, y);
      doc.text(`${stat.percent.toFixed(1)}%`, pageW - margin - 4, y, { align: 'right' });
      y += 6;
    });

    // Itemized Expenses Table
    y += 6;
    if (y > 245) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(23, 23, 23);
    doc.text(`Itemized Expenses (${scopedExpenses.length})`, margin, y);
    y += 5;

    doc.setFillColor(244, 244, 245);
    doc.rect(margin, y, pageW - margin * 2, 7, 'F');
    doc.setFontSize(8);
    doc.setTextColor(60, 56, 52);
    doc.text('Date', margin + 3, y + 4.8);
    doc.text('Description', margin + 27, y + 4.8);
    doc.text('Category', margin + 112, y + 4.8);
    doc.text('Amount', pageW - margin - 3, y + 4.8, { align: 'right' });
    y += 8.5;

    scopedExpenses.forEach((ex, idx) => {
      if (y > 278) {
        doc.addPage();
        y = 18;
      }
      if (idx % 2 === 1) {
        doc.setFillColor(250, 250, 249);
        doc.rect(margin, y - 4.2, pageW - margin * 2, 6, 'F');
      }
      const catMeta = getCategoryMeta(ex.category);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(87, 83, 78);
      doc.text(ex.date, margin + 3, y);
      doc.setTextColor(23, 23, 23);
      doc.text(ex.title.slice(0, 44), margin + 27, y);
      doc.text(catMeta.label.slice(0, 24), margin + 112, y);
      doc.setFont('helvetica', 'bold');
      doc.text(formatOriginalPrice(ex.amount, ex.currency || baseCurrency), pageW - margin - 3, y, { align: 'right' });
      y += 6;
    });

    doc.save(`expense-summary-${reportMonth === 'all' ? 'all-months' : reportMonth}.pdf`);
    onNotify('success', `Monthly expense PDF generated (${periodTitle}).`);
  };

  const maxTimelineVal = Math.max(
    1,
    ...timeline.map((t: any) => Math.max(t.companyRevenue || 0, t.expenses || 0))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-white">Finance, Commissions & Expense Ledger</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            All deals retain their original transaction currency. Manage multi-currency revenues, operating expenses, automated monthly PDF expense reports, and custom categories.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPermission('finance', 'update') && (
            <button
              type="button"
              onClick={() => {
                const initEdits: Record<string, { label: string; color: string }> = {};
                categoriesList.forEach(c => {
                  initEdits[c.id] = { label: c.label, color: c.color || '#d97706' };
                });
                setCatEdits(initEdits);
                setShowCatModal(true);
              }}
              className="inline-flex items-center gap-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Expense Categories</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowMonthlyReportModal(true)}
            className="inline-flex items-center gap-1.5 border border-amber-500/50 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>Monthly Expense Report</span>
          </button>
          {hasPermission('finance', 'create') && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDealForm(prev => ({ ...prev, currency: displayCurrency }));
                  setShowDealModal(true);
                }}
                className="inline-flex items-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg text-xs uppercase tracking-wider cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Deal</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseForm({
                    title: '',
                    category: categoriesList[0]?.id || 'marketing',
                    amount: '',
                    currency: displayCurrency,
                    date: new Date().toISOString().split('T')[0],
                    notes: ''
                  });
                  setShowExpenseModal(true);
                }}
                className="border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                + Record Expense
              </button>
            </>
          )}
          {hasPermission('finance', 'export') && (
            <>
              <button
                type="button"
                onClick={handleExportPdfReport}
                className="inline-flex items-center gap-1.5 border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Ledger PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer border border-stone-300 dark:border-stone-700"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Gross Volume ({displayCurrency})</span>
          <p className="font-serif text-2xl font-bold text-amber-600 dark:text-amber-400">
            {formatPrice(metrics.totalTransactionValue || 0, undefined, baseCurrency)}
          </p>
          <p className="text-[10px] text-stone-500">{metrics.totalDealsCount || 0} recorded transactions</p>
        </div>

        <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Brokerage Revenue ({displayCurrency})</span>
          <p className="font-serif text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatPrice(metrics.totalCompanyRevenue || 0, undefined, baseCurrency)}
          </p>
          <p className="text-[10px] text-stone-500">
            Collected: {formatPrice(metrics.totalCollectedPayments || 0, undefined, baseCurrency)} • Due: {formatPrice(metrics.totalOutstandingAmount || 0, undefined, baseCurrency)}
          </p>
        </div>

        <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Agent Commissions ({displayCurrency})</span>
          <p className="font-serif text-2xl font-bold text-sky-600 dark:text-sky-400">
            {formatPrice(metrics.totalAgentCommissions || 0, undefined, baseCurrency)}
          </p>
          <p className="text-[10px] text-stone-500">Advisor split payouts tracked</p>
        </div>

        <div className="bg-white dark:bg-stone-950 p-5 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">Operating Net Profit ({displayCurrency})</span>
          <p className="font-serif text-2xl font-bold text-stone-900 dark:text-white">
            {formatPrice(metrics.netProfit || 0, undefined, baseCurrency)}
          </p>
          <p className="text-[10px] text-stone-500">
            After {formatPrice(metrics.totalExpenses || 0, undefined, baseCurrency)} expenses
          </p>
        </div>
      </div>

      {/* Native Currency Ledgers + Monthly Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
          <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Native Transaction Currency Ledgers (Unconverted)</span>
          </h3>
          {nativeTotals.length === 0 ? (
            <p className="text-xs text-stone-500">No multi-currency deals recorded yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs tabular-nums">
              {nativeTotals.map((row: any) => (
                <div key={row.currency} className="p-3 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-amber-700 dark:text-amber-400 font-mono">{row.currency}</span>
                    <span className="text-stone-500 dark:text-stone-400 ml-2">({row.dealsCount} deals)</span>
                  </div>
                  <div className="text-right">
                    <span className="block font-bold text-stone-900 dark:text-white">
                      Vol: {formatOriginalPrice(row.transactionValue, row.currency)}
                    </span>
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      Rev: {formatOriginalPrice(row.companyRevenue, row.currency)} • Paid: {formatOriginalPrice(row.paidAmount, row.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-stone-950 p-6 rounded-2xl border border-stone-200 dark:border-stone-800 space-y-4">
          <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Monthly Commission Revenue vs Expenses ({displayCurrency})</span>
          </h3>
          {timeline.length === 0 ? (
            <p className="text-xs text-stone-500">No monthly timeline data available.</p>
          ) : (
            <div className="space-y-3 text-xs tabular-nums">
              {timeline.map((t: any) => {
                const revPct = Math.round(((t.companyRevenue || 0) / maxTimelineVal) * 100);
                const expPct = Math.round(((t.expenses || 0) / maxTimelineVal) * 100);
                return (
                  <div key={t.month} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-mono text-stone-700 dark:text-stone-300">{t.month} ({t.dealsCount} deals)</span>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        +{formatPrice(t.companyRevenue || 0, undefined, baseCurrency)} / -{formatPrice(t.expenses || 0, undefined, baseCurrency)}
                      </span>
                    </div>
                    <div className="h-2.5 bg-stone-100 dark:bg-stone-900 rounded-full overflow-hidden flex gap-0.5">
                      <div className="bg-emerald-500 h-full rounded-l-full" style={{ width: `${Math.max(revPct, 2)}%` }} />
                      <div className="bg-red-500 h-full rounded-r-full" style={{ width: `${expPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Deals Registry */}
      <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-x-auto text-xs">
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Recorded Deals & Payment Ledger</h3>
        </div>
        <table className="w-full text-left border-collapse min-w-[860px] tabular-nums">
          <thead className="bg-stone-50 dark:bg-stone-900 text-stone-500 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
            <tr>
              <th className="p-3.5">Property / Client</th>
              <th className="p-3.5">Advisor</th>
              <th className="p-3.5">Transaction Value ({displayCurrency})</th>
              <th className="p-3.5">Company Fee & Agent Split</th>
              <th className="p-3.5">Paid / Balance</th>
              <th className="p-3.5">Date</th>
              <th className="p-3.5 text-right">Payments</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
            {deals.map(d => {
              const cur = (d.currency || 'USD').toUpperCase();
              const isNative = cur === displayCurrency;
              return (
                <tr key={d.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                  <td className="p-3.5">
                    <span className="font-bold text-stone-900 dark:text-white block">{d.propertyTitle}</span>
                    <span className="text-[10px] text-stone-500 dark:text-stone-400 uppercase">{d.dealType} • {d.clientName}</span>
                  </td>
                  <td className="p-3.5 text-stone-700 dark:text-stone-300">{d.agentName}</td>
                  <td className="p-3.5 font-mono text-stone-800 dark:text-stone-200 font-semibold">
                    {formatPrice(d.transactionValue, undefined, cur)}
                    {!isNative && (
                      <span className="block text-[10px] font-normal text-stone-500">
                        Native: {formatOriginalPrice(d.transactionValue, cur)} ({cur})
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 font-mono">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold block">
                      {formatPrice(d.companyRevenue, undefined, cur)} ({d.commissionPercentage}%)
                    </span>
                    <span className="text-[10px] text-sky-700 dark:text-sky-400">
                      Agent Split: {formatPrice(d.agentCommissionAmount || 0, undefined, cur)} ({d.agentCommissionRate || 40}%)
                    </span>
                  </td>
                  <td className="p-3.5 font-mono">
                    <span className="text-stone-800 dark:text-stone-200 block">Paid: {formatPrice(d.paidAmount ?? d.companyRevenue, undefined, cur)}</span>
                    <span className={`text-[10px] ${(d.outstandingAmount || 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      Due: {formatPrice(d.outstandingAmount || 0, undefined, cur)} ({d.paymentStatus || 'paid'})
                    </span>
                  </td>
                  <td className="p-3.5 text-stone-500 dark:text-stone-400">{d.recordedDate}</td>
                  <td className="p-3.5 text-right">
                    {hasPermission('finance', 'update') && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentDeal(d);
                          setPaymentForm(prev => ({ ...prev, amount: String(d.outstandingAmount || '') }));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-amber-700 dark:text-amber-300 rounded text-[11px] font-semibold cursor-pointer"
                      >
                        <CreditCard className="w-3 h-3" />
                        <span>Add Payment</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Operating Expenses Ledger */}
      <div className="bg-white dark:bg-stone-950 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden text-xs">
        <div className="p-4 border-b border-stone-200 dark:border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-base font-bold text-stone-900 dark:text-white">Operating Expenses Ledger ({expenses.length})</h3>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Edit expense records, reassign categories inline, or generate monthly visual PDF summaries.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={expenseCatFilter}
              onChange={(e) => setExpenseCatFilter(e.target.value)}
              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-900 dark:text-white cursor-pointer"
            >
              <option value="all">All Categories ({categoriesList.length})</option>
              {categoriesList.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={expenseSearch}
                onChange={(e) => setExpenseSearch(e.target.value)}
                placeholder="Search expenses..."
                className="pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px] tabular-nums">
            <thead className="bg-stone-50 dark:bg-stone-900 text-stone-500 dark:text-stone-400 uppercase text-[10px] tracking-wider border-b border-stone-200 dark:border-stone-800">
              <tr>
                <th className="p-3.5">Description</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Amount</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Recorded By</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-stone-500">
                    No expense records match the active filter.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map(ex => {
                  const catMeta = getCategoryMeta(ex.category);
                  return (
                    <tr key={ex.id} className="hover:bg-stone-50 dark:hover:bg-stone-900/60">
                      <td className="p-3.5">
                        <span className="font-bold text-stone-900 dark:text-white block">{ex.title}</span>
                        {ex.notes && <span className="text-[10px] text-stone-500 dark:text-stone-400 block">{ex.notes}</span>}
                      </td>
                      <td className="p-3.5">
                        {hasPermission('finance', 'update') ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: catMeta.color || '#d97706' }}
                            />
                            <select
                              aria-label={`Change category for ${ex.title}`}
                              value={ex.category}
                              onChange={(e) => handleInlineCategoryChange(ex.id, e.target.value)}
                              className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 hover:border-amber-500/60 rounded-lg px-2 py-1 text-[11px] text-stone-900 dark:text-white cursor-pointer"
                            >
                              {!categoriesList.some(c => c.id === ex.category) && (
                                <option value={ex.category}>{catMeta.label}</option>
                              )}
                              {categoriesList.map(c => (
                                <option key={c.id} value={c.id}>{c.label}</option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: catMeta.color || '#d97706' }}
                            />
                            {catMeta.label}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-red-600 dark:text-red-400">
                        -{formatPrice(ex.amount, undefined, ex.currency || baseCurrency)}
                        {(ex.currency || baseCurrency).toUpperCase() !== displayCurrency && (
                          <span className="block text-[10px] font-normal text-stone-500 dark:text-stone-400">
                            Native: -{formatOriginalPrice(ex.amount, ex.currency || baseCurrency)} ({(ex.currency || baseCurrency).toUpperCase()})
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-mono text-stone-500 dark:text-stone-400">{ex.date}</td>
                      <td className="p-3.5 text-stone-500 dark:text-stone-400">{ex.recordedByName || 'Admin'}</td>
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {hasPermission('finance', 'update') && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditExpenseModal(ex)}
                                className="p-1.5 hover:bg-stone-100 dark:hover:bg-stone-800 rounded text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white cursor-pointer"
                                title="Edit Expense"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExpenseId(ex.id)}
                                className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950 rounded text-red-600 dark:text-red-400 cursor-pointer"
                                title="Delete Expense"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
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

      {/* Automated Monthly Expense Reporting Modal */}
      {showMonthlyReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-3xl my-8 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <div className="flex items-center gap-2">
                <PieChart className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <div>
                  <h3 className="font-serif text-lg font-bold">Automated Monthly Expense Report</h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Generates visual category breakdown charts & PDF summary based on your custom expense categories.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMonthlyReportModal(false)}
                className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-stone-50 dark:bg-stone-900 p-4 rounded-xl border border-stone-200 dark:border-stone-800">
                <div className="flex items-center gap-3">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">Select Reporting Period:</label>
                  <select
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg px-3 py-1.5 text-stone-900 dark:text-white cursor-pointer"
                  >
                    <option value="all">All Recorded Months ({expenses.length} entries)</option>
                    {availableExpenseMonths.map(m => (
                      <option key={m} value={m}>
                        {new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })} ({m})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateMonthlyExpensePdf}
                  disabled={monthlyReportData.scopedExpenses.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold px-4 py-2 rounded-lg uppercase tracking-wider cursor-pointer disabled:opacity-40"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download Monthly Expense PDF</span>
                </button>
              </div>

              {monthlyReportData.scopedExpenses.length === 0 ? (
                <div className="p-10 text-center border border-dashed border-stone-300 dark:border-stone-800 rounded-xl text-stone-500">
                  No expenses recorded for {reportMonth}. Choose another month or record an expense first.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                    <div className="p-4 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
                      <span className="text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 block">Normalized Total ({displayCurrency})</span>
                      <span className="font-serif text-xl font-bold text-red-600 dark:text-red-400">
                        {formatOriginalPrice(Math.round(monthlyReportData.totalBase), displayCurrency)}
                      </span>
                    </div>
                    <div className="p-4 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
                      <span className="text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 block">Expense Entries</span>
                      <span className="font-serif text-xl font-bold text-stone-900 dark:text-white">
                        {monthlyReportData.scopedExpenses.length}
                      </span>
                    </div>
                    <div className="p-4 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800">
                      <span className="text-[10px] uppercase tracking-wider text-stone-500 dark:text-stone-400 block">Active Categories</span>
                      <span className="font-serif text-xl font-bold text-amber-600 dark:text-amber-400">
                        {monthlyReportData.activeStats.length}
                      </span>
                    </div>
                  </div>

                  {/* Graphical Category Share Preview */}
                  <div className="p-5 bg-stone-50 dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 space-y-3 tabular-nums">
                    <h4 className="font-serif text-sm font-bold text-stone-900 dark:text-white">
                      Category Spending Breakdown Preview
                    </h4>
                    <div className="space-y-3">
                      {monthlyReportData.activeStats.map(stat => (
                        <div key={stat.id} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <div className="flex items-center gap-2">
                              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: stat.color }} />
                              <span className="font-semibold text-stone-900 dark:text-white">{stat.label}</span>
                              <span className="text-stone-500">({stat.count} items)</span>
                            </div>
                            <span className="font-mono font-bold text-stone-900 dark:text-stone-200">
                              {formatOriginalPrice(Math.round(stat.baseAmount), displayCurrency)} ({stat.percent.toFixed(1)}%)
                            </span>
                          </div>
                          <div className="h-2.5 bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${Math.max(4, stat.percent)}%`, backgroundColor: stat.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Record Deal Modal */}
      {showDealModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-lg p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-lg font-bold text-amber-600 dark:text-amber-400">Record Real Estate Deal (Original Currency)</h3>
              <button type="button" onClick={() => setShowDealModal(false)} className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateDeal} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-500 dark:text-stone-400 mb-1">Link Portfolio Property (Optional)</label>
                <select
                  value={dealForm.propertyId}
                  onChange={(e) => {
                    const prop = properties.find(p => p.id === e.target.value);
                    setDealForm(prev => ({
                      ...prev,
                      propertyId: e.target.value,
                      propertyTitle: prop ? prop.title : prev.propertyTitle,
                      currency: prop ? (prop.originalCurrency || prop.currency || prev.currency) : prev.currency,
                      transactionValue: prop ? String(prop.originalPrice ?? prop.price) : prev.transactionValue
                    }));
                  }}
                  className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white"
                >
                  <option value="">-- Custom / Off-Market Deal --</option>
                  {properties.map(p => <option key={p.id} value={p.id}>{p.title} ({p.refNumber})</option>)}
                </select>
              </div>
              <input required placeholder="Property / Deal Title *" value={dealForm.propertyTitle} onChange={(e) => setDealForm({ ...dealForm, propertyTitle: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <div className="grid grid-cols-2 gap-2">
                <select value={dealForm.dealType} onChange={(e) => setDealForm({ ...dealForm, dealType: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  <option value="sale">Sale</option>
                  <option value="rental">Rental</option>
                  <option value="lease">Lease</option>
                  <option value="land">Land</option>
                  <option value="commercial">Commercial</option>
                </select>
                <input required placeholder="Client Name *" value={dealForm.clientName} onChange={(e) => setDealForm({ ...dealForm, clientName: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={dealForm.agentUserId} onChange={(e) => setDealForm({ ...dealForm, agentUserId: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  <option value="">Current User (Advisor)</option>
                  {agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <select value={dealForm.currency} onChange={(e) => setDealForm({ ...dealForm, currency: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  {currencies.map(c => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-stone-500 dark:text-stone-400 text-[10px] mb-1">Deal Value *</label>
                  <input type="number" required value={dealForm.transactionValue} onChange={(e) => setDealForm({ ...dealForm, transactionValue: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-stone-400 text-[10px] mb-1">Agency Comm %</label>
                  <input type="number" step="0.1" required value={dealForm.commissionPercentage} onChange={(e) => setDealForm({ ...dealForm, commissionPercentage: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-stone-400 text-[10px] mb-1">Agent Split %</label>
                  <input type="number" step="1" value={dealForm.agentCommissionRate} onChange={(e) => setDealForm({ ...dealForm, agentCommissionRate: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-stone-500 dark:text-stone-400 text-[10px] mb-1">Initial Paid</label>
                  <input type="number" placeholder="Auto if completed" value={dealForm.paidAmount} onChange={(e) => setDealForm({ ...dealForm, paidAmount: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-stone-400 text-[10px] mb-1">Date</label>
                  <input type="date" value={dealForm.recordedDate} onChange={(e) => setDealForm({ ...dealForm, recordedDate: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-stone-500 dark:text-stone-400 text-[10px] mb-1">Status</label>
                  <select value={dealForm.status} onChange={(e) => setDealForm({ ...dealForm, status: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white">
                    <option value="completed">Completed</option>
                    <option value="in_progress">In Progress</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDealModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Recording...' : 'Record Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentDeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-serif text-base font-bold text-amber-600 dark:text-amber-400">
              Record Payment ({paymentDeal.currency}) — {paymentDeal.propertyTitle}
            </h3>
            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-500 dark:text-stone-400 mb-1">Amount in {paymentDeal.currency} *</label>
                <input type="number" step="0.01" required value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  <option value="wire_transfer">Wire Transfer</option>
                  <option value="escrow">Escrow Release</option>
                  <option value="card">Card</option>
                  <option value="cheque">Cheque</option>
                </select>
                <input type="date" value={paymentForm.paidAt} onChange={(e) => setPaymentForm({ ...paymentForm, paidAt: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <input placeholder="Transaction / Escrow Reference" value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPaymentDeal(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-emerald-600 text-white font-bold rounded-lg uppercase cursor-pointer">Save Payment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record / Edit Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3">
              <h3 className="font-serif text-base font-bold text-amber-600 dark:text-amber-400">
                {editingExpense ? 'Edit Expense Record' : 'Record Business Expense'}
              </h3>
              <button type="button" onClick={() => { setShowExpenseModal(false); setEditingExpense(null); }} className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} className="space-y-3 text-xs">
              <input required placeholder="Expense Description *" value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              <div className="grid grid-cols-2 gap-2">
                <select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  {categoriesList.map(c => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <select value={expenseForm.currency} onChange={(e) => setExpenseForm({ ...expenseForm, currency: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white">
                  {currencies.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.01" required placeholder="Amount *" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
                <input type="date" value={expenseForm.date} onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })} className="bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white" />
              </div>
              <textarea rows={2} placeholder="Notes / Vendor Reference (optional)" value={expenseForm.notes} onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })} className="w-full bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-lg p-2.5 text-stone-900 dark:text-white resize-none" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setShowExpenseModal(false); setEditingExpense(null); }} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-amber-600 text-stone-950 font-bold rounded-lg uppercase cursor-pointer">
                  {saving ? 'Saving...' : editingExpense ? 'Save Changes' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Expense Confirmation */}
      {confirmDeleteExpenseId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-sm p-6 space-y-4 text-xs">
            <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-white">Delete Expense Record?</h3>
            <p className="text-stone-600 dark:text-stone-400">
              This permanently removes the expense entry and updates operating net profit metrics.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeleteExpenseId(null)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                Cancel
              </button>
              <button type="button" disabled={saving} onClick={handleDeleteExpense} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg cursor-pointer">
                {saving ? 'Deleting...' : 'Delete Expense'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Expense Categories Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-white rounded-2xl w-full max-w-2xl my-8 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="font-serif text-lg font-bold">Manage Expense Categories</h3>
              </div>
              <button type="button" onClick={() => setShowCatModal(false)} className="text-stone-500 hover:text-stone-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs">
              <form onSubmit={handleCreateCategory} className="bg-stone-50 dark:bg-stone-900/70 border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-2.5">
                <h4 className="font-semibold text-amber-700 dark:text-amber-300 uppercase text-[11px] tracking-wider">Add New Expense Category</h4>
                <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                  <input
                    required
                    value={newCatForm.label}
                    onChange={(e) => setNewCatForm(prev => ({ ...prev, label: e.target.value }))}
                    placeholder="Category name (e.g. Concierge Events)"
                    className="flex-1 min-w-[180px] bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                  />
                  <input
                    type="color"
                    value={newCatForm.color}
                    onChange={(e) => setNewCatForm(prev => ({ ...prev, color: e.target.value }))}
                    aria-label="New category badge color"
                    className="w-10 h-9 rounded border border-stone-300 dark:border-stone-700 bg-transparent cursor-pointer"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg cursor-pointer shrink-0"
                  >
                    + Add Category
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {categoriesList.map(cat => {
                  const edit = catEdits[cat.id] || { label: cat.label, color: cat.color || '#d97706' };
                  const inUseCount = expenses.filter(e => e.category === cat.id).length;
                  return (
                    <div key={cat.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-stone-50 dark:bg-stone-900 p-3 rounded-xl border border-stone-200 dark:border-stone-800">
                      <input
                        type="color"
                        value={edit.color}
                        onChange={(e) => setCatEdits(prev => ({ ...prev, [cat.id]: { ...edit, color: e.target.value } }))}
                        className="w-8 h-8 rounded border border-stone-300 dark:border-stone-700 bg-transparent cursor-pointer shrink-0"
                      />
                      <input
                        value={edit.label}
                        onChange={(e) => setCatEdits(prev => ({ ...prev, [cat.id]: { ...edit, label: e.target.value } }))}
                        className="flex-1 min-w-[150px] bg-white dark:bg-stone-950 border border-stone-300 dark:border-stone-700 rounded-lg p-2 text-stone-900 dark:text-white"
                      />
                      <span className="text-[10px] font-mono text-stone-500 w-24 truncate">
                        {cat.id} ({inUseCount})
                      </span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveCategoryEdit(cat)}
                        className="px-3 py-1.5 bg-stone-200 dark:bg-stone-800 hover:bg-amber-600 hover:text-stone-950 text-amber-700 dark:text-amber-300 font-semibold rounded-lg cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        disabled={saving || categoriesList.length <= 1}
                        onClick={() => handleDeleteCategory(cat)}
                        className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 rounded-lg disabled:opacity-30 cursor-pointer"
                        title="Remove Category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2 border-t border-stone-200 dark:border-stone-800">
                <button type="button" onClick={() => setShowCatModal(false)} className="px-4 py-2 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 cursor-pointer">
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
